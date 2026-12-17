import assert from "node:assert/strict";
import { test } from "node:test";
import { createPayments } from "../../../src/server/zanda/endpoints/payments.ts";
import { createZandaTransport } from "../../../src/server/zanda/transport.ts";

const range = { since: "2026-12-01", until: "2026-12-31" };
const payment = { id: 17, isActive: true, receivedAt: range.since, total: "120.50" };

function page(records, nextCursor) {
  return Response.json({
    pageSize: 100, items: records.map(data => ({ data })), hasNextPage: !!nextCursor, nextCursor,
  }, { headers: { "Content-Type": "application/vnd.zandaapi+json" } });
}

function reader(fetch) {
  return createPayments(createZandaTransport({ apiKey: "synthetic", fetch }))({});
}

test("payments use inclusive receipt dates and return only signed cents and dates, once per ID", async () => {
  const queries = [];
  const read = reader(async url => {
    const { pathname, searchParams } = new URL(url);
    queries.push({ pathname, ...Object.fromEntries(searchParams) });
    if (!searchParams.has("cursor")) return page([
      { ...payment, notes: "private", client: { id: 1 }, invoices: [{ id: 2 }, { id: 3 }] },
      { ...payment, id: 18, receivedAt: "2026-11-30" },
      { ...payment, id: 19, isActive: false },
    ], "next+page");
    return page([
      { ...payment, id: "17", total: 120.5 },
      { ...payment, id: 20, receivedAt: range.until, total: -5.25 },
      { ...payment, id: 21, receivedAt: "2027-01-01" },
    ]);
  });
  assert.deepEqual(await read(range), {
    type: "loaded", records: [{ date: range.since, amount: 12050 }, { date: range.until, amount: -525 }],
  });
  const filters = {
    pathname: "/api/v1/payments", isActive: "true", sort: "id:asc", pageSize: "100",
    receivedAfter: range.since, receivedBefore: range.until,
  };
  assert.deepEqual(queries, [filters, { ...filters, cursor: "next+page" }]);
});

test("unverifiable payments and conflicting duplicates fail instead of understating receipts", async () => {
  for (const change of [
    { id: null }, { receivedAt: "2026-12-32" }, { total: "100.005" }, { total: 99 }, { receivedAt: range.until },
  ]) {
    const read = reader(async () => page([payment, { ...payment, ...change }]));
    assert.deepEqual(await read(range), { type: "failed", reason: "invalid_response" });
  }
});

test("a truncated payment scan never returns a partial total", async () => {
  let pages = 0;
  const read = reader(async () => page([payment], String(++pages)));
  assert.deepEqual(await read(range), { type: "failed", reason: "page_limit" });
});
