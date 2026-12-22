import assert from "node:assert/strict";
import { test } from "node:test";
import { invoiceLists } from "../../../src/dashboard/practice/billing/invoiceFilters.ts";
import { readBillingBatch, readOutstanding } from "../../../src/shared/zanda/billing.ts";
import { createZandaClient } from "../../../src/server/zanda/client.ts";
import { zandaPage, zandaResponse } from "../support/zanda-responses.mjs";

const invoice = {
  invoiceNumber: 101, isActive: true, totalCharges: "150.10", totalPayments: 0, emailedAt: null,
  invoiceDueDate: "2026-12-20T00:00:00+08:00", appointment: { id: 7, appointmentStart: "2026-12-01T15:00:00+08:00" },
  providedTo: { id: 21, name: "Alex Lee" }, payableBy: "Sponsor", invoiceItems: [{ name: "Private service" }],
};
const emailedAt = "2026-12-02T12:00:00+08:00";

test("billing separates overdue, unpaid and unsent invoices when the Perth date changes", () => {
  const today = "2026-12-16";
  const past = "2026-12-15";
  const rows = [
    { number: "1", balance: 50, due: past, date: past, emailed: past },
    { number: "2", balance: 80, due: today, date: today },
    { number: "3", balance: 30, due: null, date: "2026-12-13" },
    { number: "4", balance: 0, due: past, date: "2026-12-11" },
    { number: "5", balance: 120, due: past, date: "2026-12-10" },
  ];
  const numbers = invoices => invoices.map(row => row.number);
  const lists = invoiceLists(rows, today);
  assert.deepEqual(numbers(lists.overdue), ["5", "1"]);
  assert.deepEqual(numbers(lists.unpaid), ["5", "3", "1", "2"]);
  assert.deepEqual(numbers(lists.email), ["2", "3", "4", "5"]);
  assert.deepEqual(numbers(invoiceLists(rows, today, "due").unsent), ["5", "2", "3"]);
  assert.deepEqual(numbers(invoiceLists(rows, "2026-12-17").overdue), ["5", "1", "2"]);
});

function billingClient(context, fetch) {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-16T10:30:00+08:00") });
  return createZandaClient({ apiKey: "synthetic", fetch });
}

test("practice billing includes paid unsent invoices and positive balances irrespective of email or due date", async context => {
  const client = billingClient(context, async url => {
    assert.equal(new URL(url).searchParams.has("isPaid"), false);
    return zandaPage([
      invoice,
      { ...invoice, invoiceNumber: 102, totalPayments: 150.1, emailedAt: undefined },
      { ...invoice, invoiceNumber: 103, providedTo: { name: "Sam" }, totalPayments: "100.05", emailedAt },
      { ...invoice, invoiceNumber: 104, totalPayments: 150.1, emailedAt },
      { ...invoice, invoiceNumber: 105, emailedAt, totalPayments: 200 },
      { ...invoice, invoiceNumber: 106, isActive: false },
      { ...invoice, invoiceNumber: 107, appointment: null },
      { ...invoice, invoiceNumber: 108, appointment: { id: 8, appointmentStart: "2026-12-16T03:00:00Z" } },
    ]);
  });
  const { batch } = await client.getBillingStatus();
  assert.ok(readBillingBatch(batch));
  assert.equal(batch.unverified, 0);
  assert.deepEqual(batch.invoices.map(row => [row.number, row.emailed, row.balance]), [
    ["101", null, 15010], ["102", null, 0], ["103", "2026-12-02", 5005],
  ]);
  assert.partialDeepStrictEqual(batch.invoices[0], { appointmentId: 7, client: "Alex Lee", payer: "Sponsor" });
  assert.doesNotMatch(JSON.stringify(batch), /Private service/);
});

test("Overview counts unpaid balances once and only lists unsent invoices with money owing", async context => {
  const client = billingClient(context, async url => {
    assert.equal(new URL(url).searchParams.get("isPaid"), "false");
    const partPaid = { ...invoice, invoiceNumber: 102, totalPayments: 100, invoiceDueDate: "2026-12-15", emailedAt };
    return zandaPage([
      invoice, partPaid, partPaid,
      { ...invoice, invoiceNumber: 103, totalPayments: 150.1 },
      { ...invoice, invoiceNumber: 104, appointment: { appointmentStart: "2026-12-17T09:00:00+08:00" } },
      { ...invoice, invoiceNumber: 105, totalPayments: 140, appointment: { appointmentStart: "2026-12-14T09:00:00+08:00" } },
    ]);
  });
  const { summary } = await client.getOutstanding();
  assert.deepEqual(summary, {
    balance: 21030, count: 3, overdue: 1, incomplete: false,
    unsent: [
      { number: "105", client: "Alex Lee", date: "2026-12-14", balance: 1010 },
      { number: "101", client: "Alex Lee", date: "2026-12-01", balance: 15010 },
    ],
  });
  assert.deepEqual(readOutstanding(summary), summary);
  assert.equal(readOutstanding({ ...summary, balance: 1 }), undefined);
  assert.equal(readOutstanding({ ...summary, unsent: [summary.unsent[0], summary.unsent[0]] }), undefined);
});

test("a malformed deadline leaves a known balance visible and marks overdue checks incomplete", async context => {
  const client = billingClient(context, async () => zandaPage([
    { ...invoice, invoiceDueDate: "2026-02-30" },
    { ...invoice, invoiceNumber: 102, invoiceDueDate: null },
  ]));
  const { batch } = await client.getBillingStatus();
  assert.deepEqual(readBillingBatch(batch).invoices.map(row => [row.due, row.invalidDueDate]), [
    [null, true], [null, undefined],
  ]);
  const { summary } = await client.getOutstanding();
  assert.equal(summary.balance, 30020);
  assert.equal(summary.incomplete, true);
  assert.equal(summary.overdue, 0);
});

test("only ended sessions qualify, including earlier today and overnight bookings", async context => {
  const visits = [
    { id: 1, date: "2026-12-16", startAt: "09:30", endAt: "10:30" },
    { id: 2, date: "2026-12-16", startAt: "10:00", endAt: "11:00" },
    { id: 3, date: "2026-12-15", startAt: "23:45", endAt: "00:35" },
  ];
  const client = billingClient(context, async url => {
    const path = new URL(url).pathname;
    if (path.endsWith("/invoices")) {
      return zandaPage(visits.map(visit => ({
        ...invoice, invoiceNumber: visit.id,
        appointment: { id: visit.id, appointmentStart: `${visit.date}T${visit.startAt}:00+08:00` },
      })));
    }
    const visit = visits.find(item => path.endsWith(`/appointments/${item.id}`));
    return zandaResponse({ data: { ...visit, attendanceState: "Confirmed", notes: "Private note" } });
  });
  const { batch } = await client.getBillingStatus();
  assert.deepEqual(batch.invoices.map(row => row.number), ["1", "3"]);
  assert.doesNotMatch(JSON.stringify(batch), /Private/);
});

test("missing session times and invalid amounts flag incomplete results without inventing a debt", async context => {
  const client = billingClient(context, async url => new URL(url).pathname.endsWith("/invoices")
    ? zandaPage([{ ...invoice, appointment: { id: 8 } }, { ...invoice, totalCharges: null }, { ...invoice, emailedAt: "bad" }])
    : new Response(null, { status: 404 }));
  const { batch } = await client.getBillingStatus();
  assert.equal(batch.unverified, 3);
  assert.deepEqual(batch.invoices, []);
});

test("a partial scan flags Today's balance and lets Billing resume with the returned cursor", async context => {
  const client = billingClient(context, async url => {
    const cursor = new URL(url).searchParams.get("cursor");
    if (cursor === "cycle") return zandaPage([], "cycle");
    if (cursor === "page+6") return zandaPage([invoice]);
    const page = cursor ? Number(cursor.split("+")[1]) : 1;
    return zandaPage([{ ...invoice, invoiceNumber: page }], `page+${page + 1}`);
  });

  const { summary } = await client.getOutstanding();
  assert.equal(summary.incomplete, true);
  assert.equal(summary.count, 5);
  const { batch } = await client.getBillingStatus();
  assert.equal(batch.nextCursor, "page+6");
  const next = await client.getBillingStatus(batch.nextCursor);
  assert.deepEqual(next.batch.invoices.map(row => row.number), ["101"]);
  assert.equal(next.batch.nextCursor, null);
  assert.deepEqual(await client.getBillingStatus("cycle"), { type: "failed", reason: "invalid_response" });
});
