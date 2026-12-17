import assert from "node:assert/strict";
import { test } from "node:test";
import { createResources } from "../../../src/server/zanda/endpoints/index.ts";
import { readReportInvoices } from "../../../src/server/zanda/services/reportInvoices.ts";
import { createZandaTransport } from "../../../src/server/zanda/transport.ts";

const range = { since: "2026-12-15", until: "2027-01-11" };
const invoice = {
  id: 8, invoiceNumber: 101, invoiceDate: "2026-12-16", isActive: true, totalCharges: "150.10", totalPayments: 100,
};

function resources(fetch) {
  return createResources(createZandaTransport({ apiKey: "synthetic", fetch })).read();
}

function response(body) {
  return Response.json(body, { headers: { "Content-Type": "application/vnd.zandaapi+json" } });
}

function page(records, nextCursor) {
  return response({ pageSize: 100, items: records.map(data => ({ data })), hasNextPage: !!nextCursor, nextCursor });
}

test("the report matches only linked invoice IDs across pages and finds an invoice issued outside the period", async () => {
  const pages = [];
  const details = [];
  const zanda = resources(async (url, options) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith("/invoices")) {
      pages.push({ zone: options.headers["X-Time-Zone"], ...Object.fromEntries(searchParams) });
      return searchParams.has("cursor")
        ? page([invoice])
        : page([{ ...invoice, id: 18, invoiceNumber: 8 }, { ...invoice, id: "9", invoiceNumber: 102 }], "next+page");
    }
    details.push(pathname);
    return response({ data: { ...invoice, id: 10, invoiceNumber: 103, invoiceDate: "2027-01-15" } });
  });
  const invoices = await readReportInvoices(zanda, range, [{ invoiceIds: [8, null, 10] }, { invoiceIds: [9, 10] }]);
  const filters = {
    zone: "Australia/Perth", invoiceDateFrom: "2026-12-15T00:00:00", invoiceDateTo: "2027-01-11T23:59:59",
    isActive: "true", sort: "id:desc", pageSize: "100",
  };
  assert.deepEqual(pages, [filters, { ...filters, cursor: "next+page" }]);
  assert.deepEqual(details, ["/api/v1/invoices/10"]);
  assert.deepEqual([...invoices.keys()].sort((a, b) => a - b), [8, 9, 10]);
  assert.deepEqual(invoices.get(8).totals, { charges: 15010, paid: 10000, balance: 5010 });
  assert.equal(invoices.get(10).issued, "2027-01-15");
});

test("the report distinguishes deleted invoices from missing, conflicting and unreadable records", async () => {
  const zanda = resources(async url => {
    if (url.endsWith("/invoices/9")) return response({ data: { id: 9, isActive: false } });
    if (url.endsWith("/invoices/10")) return response({ data: { ...invoice, id: 99 } });
    if (url.endsWith("/invoices/11")) return new Response(null, { status: 404 });
    return page([{ ...invoice, totalPayments: "unknown" }]);
  });
  const invoices = await readReportInvoices(zanda, range, [{ invoiceIds: [8, 9, 10, 11] }]);
  assert.deepEqual([...invoices.keys()], [9]);
  assert.equal(invoices.get(9).active, false);
});

test("zero links skip the scan and a rate-limited scan does not trigger direct lookups", async () => {
  let calls = 0;
  const zanda = resources(async () => {
    calls++;
    return new Response(null, { status: 429 });
  });
  assert.equal((await readReportInvoices(zanda, range, [{ invoiceIds: null }, { invoiceIds: [null] }])).size, 0);
  assert.equal(calls, 0);
  assert.equal((await readReportInvoices(zanda, range, [{ invoiceIds: [8, 9] }])).size, 0);
  assert.equal(calls, 1);
});

test("many unmatched links cannot exhaust the request budget", async () => {
  let details = 0;
  const zanda = resources(async url => {
    if (new URL(url).pathname.endsWith("/invoices")) return page([]);
    details++;
    return new Response(null, { status: 404 });
  });
  const invoiceIds = Array.from({ length: 30 }, (_, index) => index + 1);
  const invoices = await readReportInvoices(zanda, range, [{ invoiceIds }]);
  assert.equal(invoices.size, 0);
  assert.equal(details, 12);
});
