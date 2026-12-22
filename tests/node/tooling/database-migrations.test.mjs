import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";

import {
  getMigrationChecksums,
  getTransactionalStatements,
  readMigrations,
  splitSqlStatements,
} from "../../../database/migrate.mjs";

test("each migration parses into a non-empty transaction", async () => {
  const migrations = await readMigrations();
  assert.ok(migrations.length > 0);
  for (const { filename, statements } of migrations) {
    assert.ok(statements.length, filename);
  }
});

test("migration checksums survive checkout changes and accept legacy Windows hashes", () => {
  const lf = "BEGIN;\nSELECT 1;\nCOMMIT;\n";
  const crlf = lf.replaceAll("\n", "\r\n");
  const legacy = createHash("sha256").update(crlf).digest("hex");
  const { checksum, acceptedChecksums } = getMigrationChecksums(lf);
  assert.equal(getMigrationChecksums(crlf).checksum, checksum);
  assert.ok(acceptedChecksums.includes(legacy));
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
