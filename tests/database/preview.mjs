import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { neon } from "@neondatabase/serverless";

export async function getPreviewSql() {
  const envFile = new URL("../../.env.preview.local", import.meta.url);
  const preview = parseEnv(await readFile(envFile, "utf8"));
  assert.ok(preview.DATABASE_URL, "Configure Preview DATABASE_URL in .env.preview.local before running test:database.");
  return neon(preview.DATABASE_URL);
}

export function createFixtureDatabase(sql, fixtureSql) {
  return {
    async query(query, parameters) {
      // A missing fixture must fail instead of falling back to a retained table.
      const [, rows] = await sql.transaction([
        sql.query("SET LOCAL search_path = pg_catalog"),
        sql.query(fixtureSql + query.replace(/^\s*WITH/, ""), parameters),
      ], { readOnly: true });
      return rows;
    },
  };
}
