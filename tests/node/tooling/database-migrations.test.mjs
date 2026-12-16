import assert from "node:assert/strict";
import { test } from "node:test";
import { readdir } from "node:fs/promises";
import { basename } from "node:path";

import {
  getMigrationChecksums,
  getTransactionalStatements,
  readMigrations,
  runMigrationCommand,
  splitSqlStatements,
} from "../../../database/migrate.mjs";

function migrationFixture(applied) {
  const connections = [];
  const writes = [];
  const dependencies = {
    readEnvFile: (file) => `DATABASE_URL="postgres://user:secret@db.invalid/${basename(file)}"`,
    connect(url) {
      connections.push(url);
      return {
        query: (statement) => writes.push(statement),
        transaction(queries, options) {
          if (options?.readOnly) {
            if (applied instanceof Error) throw applied;
            return queries({ query: () => applied });
          }
          return queries({ query: (statement, params) => writes.push({ statement, params }) });
        },
      };
    },
  };
  return { connections, dependencies, writes };
}

test("status and apply use only the selected file even with an inherited DATABASE_URL", async (t) => {
  const original = process.env.DATABASE_URL;
  t.after(() => {
    if (original === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = original;
  });
  process.env.DATABASE_URL = "postgres://user:ambient@db.invalid/other";

  const migrations = await readMigrations();
  const { connections, dependencies, writes } = migrationFixture(migrations.slice(0, -1));
  const status = await runMigrationCommand(["status", "preview"], dependencies);
  assert.match(status, /preview: 1 pending/);
  assert.ok(status.includes(migrations.at(-1).filename));
  assert.doesNotMatch(status, /secret|postgres:/);
  assert.deepEqual(writes, []);

  const result = await runMigrationCommand(["apply", "production"], dependencies);
  assert.match(result, /production: Applied 1/);
  assert.deepEqual(connections, [
    "postgres://user:secret@db.invalid/.env.preview.local",
    "postgres://user:secret@db.invalid/.env.production.local",
  ]);
  const last = migrations.at(-1);
  assert.deepEqual(writes.at(-1).params, [last.filename, last.checksum]);
});

test("invalid commands and missing configuration fail before connecting", async () => {
  const { dependencies, connections } = migrationFixture([]);
  for (const args of [[], ["apply", "local"], ["write", "production"], ["status", "preview", "apply"]]) {
    await assert.rejects(runMigrationCommand(args, dependencies), /Usage/);
  }

  const args = ["apply", "preview"];
  dependencies.readEnvFile = () => { throw new Error("Missing file"); };
  await assert.rejects(runMigrationCommand(args, dependencies), /Missing file/);
  dependencies.readEnvFile = () => 'DATABASE_URL="  "';
  await assert.rejects(runMigrationCommand(args, dependencies), /DATABASE_URL is required/);
  assert.deepEqual(connections, []);
});

test("status leaves a fresh database untouched and propagates other database errors", async () => {
  const missing = Object.assign(new Error("Missing table"), { code: "42P01" });
  const { dependencies, writes } = migrationFixture(missing);
  const args = ["status", "preview"];
  const status = await runMigrationCommand(args, dependencies);
  assert.match(status, /Migration table absent/);
  assert.ok(status.includes((await readMigrations())[0].filename));
  assert.deepEqual(writes, []);
  await assert.rejects(runMigrationCommand(args, migrationFixture(new Error("Denied")).dependencies), /Denied/);
});

test("status and apply reject migration drift without writing", async () => {
  const [first] = await readMigrations();
  for (const action of ["status", "apply"]) {
    const { dependencies, writes } = migrationFixture([{ filename: first.filename, checksum: "edited" }]);
    await assert.rejects(runMigrationCommand([action, "preview"], dependencies), /migration has changed/);
    assert.deepEqual(writes, []);
  }
});

test("migration reader returns the complete ordered migration set", async () => {
  const migrations = await readMigrations();
  const migrationFilenames = (await readdir(new URL("../../../database/migrations/", import.meta.url)))
    .filter((filename) => filename.endsWith(".sql"))
    .sort();

  assert.ok(migrations.length > 0);

  assert.deepEqual(
    migrations.map((migration) => migration.filename),
    migrationFilenames,
  );
  assert.ok(migrations.every((migration) => /^[a-f0-9]{64}$/.test(migration.checksum)));
  assert.ok(migrations.every((migration) => migration.statements.length > 0));
});

test("migration checksums are stable across checkout line endings", () => {
  const lfSql = "BEGIN;\nSELECT 'stable';\nCOMMIT;\n";
  const crlfSql = lfSql.replaceAll("\n", "\r\n");
  const lfChecksums = getMigrationChecksums(lfSql);
  const crlfChecksums = getMigrationChecksums(crlfSql);

  assert.equal(lfChecksums.checksum, crlfChecksums.checksum);
  assert.ok(lfChecksums.acceptedChecksums.includes(crlfChecksums.checksum));
  assert.ok(crlfChecksums.acceptedChecksums.includes(lfChecksums.checksum));
});

test("SQL splitting preserves semicolons inside quoted and commented content", () => {
  const statements = splitSqlStatements(`
    SELECT 'one;two', "three;four", $$five;six$$;
    -- seven;eight
    SELECT 2 /* nine;ten */;
  `);

  assert.equal(statements.length, 2);
  assert.match(statements[0], /one;two/);
  assert.match(statements[0], /five;six/);
  assert.match(statements[1], /nine;ten/);
});

test("migration transaction boundaries are validated and removed", () => {
  assert.deepEqual(
    getTransactionalStatements("BEGIN; SELECT 1; SELECT 'two;three'; COMMIT;"),
    ["SELECT 1", "SELECT 'two;three'"],
  );
  assert.throws(
    () => getTransactionalStatements("SELECT 1;"),
    /one BEGIN followed by one COMMIT/,
  );
  assert.throws(
    () => getTransactionalStatements("BEGIN; COMMIT; SELECT 1;"),
    /one BEGIN followed by one COMMIT/,
  );
});
