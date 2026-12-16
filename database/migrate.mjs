import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseEnv } from "node:util";
import { neon } from "@neondatabase/serverless";

const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDirectory = path.join(rootDirectory, "database", "migrations");
const migrationFilenamePattern = /^\d{4}_[a-z0-9_]+\.sql$/;

function hashSql(sql) {
  return createHash("sha256").update(sql).digest("hex");
}

export function getMigrationChecksums(sql) {
  const normalizedSql = sql.replace(/\r\n?/g, "\n");
  const lineEndingVariants = new Set([
    sql,
    normalizedSql,
    normalizedSql.replaceAll("\n", "\r\n"),
  ]);

  return {
    acceptedChecksums: [...lineEndingVariants].map(hashSql),
    checksum: hashSql(normalizedSql),
  };
}

function getDollarQuoteDelimiter(sql, index) {
  const match = sql.slice(index).match(/^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/);

  return match?.[0];
}

export function splitSqlStatements(sql) {
  const statements = [];
  let currentStatement = "";
  let dollarQuoteDelimiter;
  let inBlockComment = false;
  let inDoubleQuote = false;
  let inLineComment = false;
  let inSingleQuote = false;

  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];
    const nextCharacter = sql[index + 1];

    if (inLineComment) {
      currentStatement += character;

      if (character === "\n") {
        inLineComment = false;
      }

      continue;
    }

    if (inBlockComment) {
      currentStatement += character;

      if (character === "*" && nextCharacter === "/") {
        currentStatement += nextCharacter;
        index += 1;
        inBlockComment = false;
      }

      continue;
    }

    if (dollarQuoteDelimiter) {
      if (sql.startsWith(dollarQuoteDelimiter, index)) {
        currentStatement += dollarQuoteDelimiter;
        index += dollarQuoteDelimiter.length - 1;
        dollarQuoteDelimiter = undefined;
      } else {
        currentStatement += character;
      }

      continue;
    }

    if (inSingleQuote) {
      currentStatement += character;

      if (character === "'" && nextCharacter === "'") {
        currentStatement += nextCharacter;
        index += 1;
      } else if (character === "'") {
        inSingleQuote = false;
      }

      continue;
    }

    if (inDoubleQuote) {
      currentStatement += character;

      if (character === '"' && nextCharacter === '"') {
        currentStatement += nextCharacter;
        index += 1;
      } else if (character === '"') {
        inDoubleQuote = false;
      }

      continue;
    }

    if (character === "-" && nextCharacter === "-") {
      currentStatement += `${character}${nextCharacter}`;
      index += 1;
      inLineComment = true;
      continue;
    }

    if (character === "/" && nextCharacter === "*") {
      currentStatement += `${character}${nextCharacter}`;
      index += 1;
      inBlockComment = true;
      continue;
    }

    if (character === "'") {
      currentStatement += character;
      inSingleQuote = true;
      continue;
    }

    if (character === '"') {
      currentStatement += character;
      inDoubleQuote = true;
      continue;
    }

    if (character === "$") {
      const delimiter = getDollarQuoteDelimiter(sql, index);

      if (delimiter) {
        currentStatement += delimiter;
        index += delimiter.length - 1;
        dollarQuoteDelimiter = delimiter;
        continue;
      }
    }

    if (character === ";") {
      const statement = currentStatement.trim();

      if (statement) {
        statements.push(statement);
      }

      currentStatement = "";
      continue;
    }

    currentStatement += character;
  }

  const trailingStatement = currentStatement.trim();

  if (trailingStatement) {
    statements.push(trailingStatement);
  }

  if (inBlockComment || inDoubleQuote || inSingleQuote || dollarQuoteDelimiter) {
    throw new Error("Migration contains an unterminated SQL string, identifier, or comment.");
  }

  return statements;
}

function removeSqlComments(statement) {
  return statement
    .replaceAll(/--[^\r\n]*/g, "")
    .replaceAll(/\/\*[\s\S]*?\*\//g, "")
    .trim()
    .toUpperCase();
}

export function getTransactionalStatements(sql) {
  const statements = splitSqlStatements(sql);
  const normalizedStatements = statements.map((statement) => removeSqlComments(statement));

  if (
    normalizedStatements[0] !== "BEGIN"
    || normalizedStatements.at(-1) !== "COMMIT"
    || normalizedStatements.slice(1, -1).some((statement) => (
      statement === "BEGIN" || statement === "COMMIT"
    ))
  ) {
    throw new Error("Each migration must contain one BEGIN followed by one COMMIT.");
  }

  return statements.slice(1, -1);
}

export async function readMigrations(directory = migrationsDirectory) {
  const filenames = (await readdir(directory))
    .filter((filename) => filename.endsWith(".sql"))
    .sort();

  if (filenames.some((filename) => !migrationFilenamePattern.test(filename))) {
    throw new Error("Migration filenames must use the 0000_lowercase_name.sql format.");
  }

  return Promise.all(filenames.map(async (filename) => {
    const sql = await readFile(path.join(directory, filename), "utf8");
    const checksums = getMigrationChecksums(sql);

    return {
      ...checksums,
      filename,
      statements: getTransactionalStatements(sql),
    };
  }));
}

async function readAppliedMigrations(sql) {
  try {
    const [rows] = await sql.transaction((transaction) => [
      transaction.query("SELECT filename, checksum FROM visit_schema_migrations ORDER BY filename"),
    ], { readOnly: true });
    return rows;
  } catch (error) {
    // PostgreSQL undefined_table. A status check must leave a fresh database untouched.
    if (error?.code === "42P01") return null;
    throw error;
  }
}

function pendingMigrations(migrations, appliedRows) {
  const byFilename = new Map(migrations.map((migration) => [migration.filename, migration]));

  for (const { filename, checksum } of appliedRows) {
    const migration = byFilename.get(filename);
    if (!migration) {
      throw new Error(`Database contains migration absent from this checkout: ${filename}`);
    }
    if (!migration.acceptedChecksums.includes(checksum)) {
      throw new Error(`Applied migration has changed: ${filename}`);
    }
    byFilename.delete(filename);
  }

  return [...byFilename.values()];
}

async function applyPendingMigrations(sql, pending, createLedger) {
  if (createLedger) {
    await sql.query(`
      CREATE TABLE IF NOT EXISTS visit_schema_migrations (
        filename TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `, []);
  }

  for (const migration of pending) {
    await sql.transaction((transaction) => [
      ...migration.statements.map((statement) => transaction.query(statement, [])),
      transaction.query(
        "INSERT INTO visit_schema_migrations (filename, checksum) VALUES ($1, $2)",
        [migration.filename, migration.checksum],
      ),
    ]);
  }
}

async function connectToTarget(target, { readEnvFile = readFile, connect = neon } = {}) {
  const filename = `.env.${target}.local`;
  const env = parseEnv(await readEnvFile(path.join(rootDirectory, filename), "utf8"));
  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error(`DATABASE_URL is required in ${filename}.`);
  }

  try {
    return connect(databaseUrl);
  } catch {
    // The driver can include the entire connection string in a parse error.
    throw new Error(`Invalid DATABASE_URL in ${filename}.`);
  }
}

export async function runMigrationCommand(args, dependencies) {
  const [action, target] = args;
  if (
    args.length !== 2 ||
    !["status", "apply"].includes(action) ||
    !["preview", "production"].includes(target)
  ) {
    throw new Error("Usage: node database/migrate.mjs <status|apply> <preview|production>");
  }

  const sql = await connectToTarget(target, dependencies);
  const migrations = await readMigrations();
  const applied = await readAppliedMigrations(sql);
  const pending = pendingMigrations(migrations, applied ?? []);
  if (pending.length === 0) {
    return `${target}: Database schema is current (${migrations.length} migrations).`;
  }

  const names = pending.map((migration) => migration.filename).join(", ");
  if (action === "status") {
    const ledger = applied === null ? "Migration table absent. " : "";
    return `${target}: ${ledger}${pending.length} pending migration(s): ${names}`;
  }

  await applyPendingMigrations(sql, pending, applied === null);
  return `${target}: Applied ${pending.length} migration(s): ${names}`;
}

const invokedFile = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : undefined;

if (invokedFile === import.meta.url) {
  runMigrationCommand(process.argv.slice(2)).then(console.log).catch((error) => {
    console.error(error instanceof Error ? error.message : "Database migration failed.");
    process.exitCode = 1;
  });
}
