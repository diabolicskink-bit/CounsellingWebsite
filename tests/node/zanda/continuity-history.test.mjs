import assert from "node:assert/strict";
import { test } from "node:test";
import { loadContinuityHistory } from "../../../src/server/zanda/services/continuityHistory.ts";
import { readReportInvoices } from "../../../src/server/zanda/services/reportInvoices.ts";
import { shiftDateKey } from "../../../src/shared/dates.ts";
import { caseloadMovement, readContinuityHistory } from "../../../src/shared/zanda/continuityHistory.ts";

const start = "2027-01-01";
const flag = { flag: "Initial Appointment" };
const unavailable = { type: "failed", reason: "timeout" };

function session(id, client, days, fields = {}) {
  return {
    id, clientIds: [client], invoiceIds: [], personal: false, notes: "private",
    fields: { date: shiftDateKey(start, days), startAt: "09:00", endAt: "09:50", attendanceState: "Completed", ...fields },
  };
}

async function history(context, rows, {
  end = "2027-01-31", today = "2028-02-01", invoices, failLater = false,
} = {}) {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse(`${today}T12:00:00+08:00`) });
  const zanda = {
    appointments: {
      async list({ since, until }) {
        if (failLater && since > end) return unavailable;
        const records = rows.filter(({ fields }) => fields.date >= since && fields.date <= until)
          .sort((a, b) => a.fields.date.localeCompare(b.fields.date));
        return { type: "loaded", records };
      },
    },
    invoices,
  };
  const result = await loadContinuityHistory(zanda, { start, end });
  assert.equal(result.type, "loaded");
  assert.doesNotMatch(JSON.stringify(result.report), /private|clientId|invoiceId|appointmentId|notes/);
  const report = readContinuityHistory(result, start, end);
  assert.ok(report);
  return report;
}

test("month-end activity uses 42 inclusive days and keeps empty months and distinct period totals", async context => {
  const report = await history(context, [
    session(1, 1, -42), session(2, 2, -43), session(3, 3, -12), session(4, 4, -11),
    session(5, 1, 4), session(6, 2, 5), session(7, 5, 29, flag), session(8, 5, 30, flag),
    session(9, 5, 59, flag), session(10, 1, 59),
    session(11, 6, 14, { ...flag, endAt: "09:15" }), session(12, null, 17, flag),
    session(13, 7, 17, { ...flag, attendanceState: "Pending" }), { ...session(14, 8, 17, flag), personal: true },
  ], { end: "2027-03-31", today: "2027-04-01" });
  assert.deepEqual(report.months.map(row => [
    row.month, row.clients, row.initial, row.returning, row.inactive, row.active, row.sessions,
  ]), [
    ["2027-01", 3, 1, 1, 1, 4, 4],
    ["2027-02", 0, 0, 0, 3, 1, 0],
    ["2027-03", 2, 1, 1, 0, 2, 2],
  ]);
  assert.deepEqual(report.totals, {
    clients: 3, initial: 1, sessions: 6, invoiced: 0, withoutInvoice: 6, unchecked: 0,
  });
  assert.equal(report.unlinked, 1);
  assert.equal(report.unresolved, 1);
  assert.deepEqual(report.months.map(row => row.opening), [3, 4, 1]);
  assert.deepEqual(report.months.map(caseloadMovement), [
    { net: 1, joined: 2, flagged: 1 },
    { net: -3, joined: 0, flagged: 0 },
    { net: 1, joined: 1, flagged: 0 }, // The March initial flag belongs to a client active in February.
  ]);
  const inconsistent = structuredClone(report);
  inconsistent.months[2].opening = 0;
  assert.equal(readContinuityHistory({ report: inconsistent }, start, report.end), undefined);
  assert.equal(report.lifespan.recent, 1);
  assert.equal(report.lifespan.medianDays, null);
  assert.equal(report.lifespan.toDate.medianDays, 30);
  assert.equal(readContinuityHistory({ report }, start, "2027-01-31"), undefined);
  report.months[0].clients++;
  assert.equal(readContinuityHistory({ report }, start, report.end), undefined);
});

test("each flagged start gets its own 90-day income and up to a year of attendance beyond the selected month", async context => {
  const rows = [
    session(1, 1, 0, { startAt: "08:00", endAt: "08:50" }), session(2, 1, 0, flag),
    session(3, 1, 30, flag), session(4, 1, 60), session(5, 1, 90), session(6, 1, 180), session(7, 1, 365),
    session(8, 2, 0, flag), session(9, 2, 1, { attendanceState: "No Show" }),
    session(10, 3, 0, flag), session(11, 3, 91), session(12, 3, 336),
    session(13, 4, 0, flag), session(14, 4, 1), session(15, 4, 61), session(16, 2, 366),
  ].map(row => ({ ...row, invoiceIds: [row.id + 100, row.id + 100] }));
  const invoices = {
    async issuedDuring({ since, until }) {
      const records = rows.filter(row => row.fields.date >= since && row.fields.date <= until)
        .map(({ id }) => ({ id: id + 100, active: true, items: [], totals: { charges: 12000, paid: 10000 } }));
      return { type: "loaded", records };
    },
  };
  const { lifespan, totals, through } = await history(context, rows, { invoices });
  assert.equal(through, "2028-01-01");
  assert.equal(totals.clients, 4);
  assert.equal(totals.invoiced, 84000);
  assert.equal(lifespan.observed, 4);
  assert.deepEqual(lifespan.frequency, [2, 1, 1, 0, 0]);
  assert.equal(lifespan.medianDays, 30.5);
  assert.equal(lifespan.medianRepeatDays, 75.5);
  assert.equal(lifespan.invoiced, 108000);
  assert.deepEqual(lifespan.toDate, { clients: 4, once: 1, medianDays: 198.5, medianRepeatDays: 336 });
  assert.deepEqual(lifespan.milestones.map(point => [point.eligible, point.attended]), [[4, 2], [4, 1], [4, 2], [4, 1], [4, 2]]);
});

test("recent starts and unresolved outcomes stay out of the 90-day sample", async context => {
  const { lifespan } = await history(context, [
    session(1, 1, 0, flag), session(2, 2, 1, flag), session(3, 3, 0, flag),
    session(4, 3, 50, { attendanceState: "Confirmed" }),
  ], { today: "2027-04-02" });
  assert.deepEqual([lifespan.observed, lifespan.recent, lifespan.incomplete], [1, 1, 1]);
  assert.equal(lifespan.frequency[0], 1);
  assert.equal(lifespan.medianDays, 0);
  assert.equal(lifespan.medianRepeatDays, null);
  assert.deepEqual(lifespan.milestones.map(point => point.eligible), [3, 2, 2, 0, 0]);
  assert.equal(lifespan.toDate.clients, 2);
});

test("failed follow-up and invoice scans preserve attendance without implying zero income or a lost client", async context => {
  const report = await history(context, [
    { ...session(1, 1, 1, flag), invoiceIds: [81] }, session(2, 2, 34),
  ], { end: "2027-02-28", failLater: true, invoices: { issuedDuring: async () => unavailable } });
  assert.equal(report.followUpUnavailable, true);
  assert.equal(report.through, report.end);
  assert.equal(report.totals.sessions, 2);
  assert.equal(report.totals.invoiced, null);
  assert.equal(report.totals.unchecked, 1);
  assert.equal(report.months[0].invoiced, null);
  assert.equal(report.months[1].invoiced, 0);
  assert.equal(report.lifespan.incomplete, 1);
  assert.equal(report.lifespan.toDate.clients, 0);
  assert.equal(report.lifespan.frequency[0], 0);
});

test("the history finance deadline preserves verified windows and suppresses late invoice lookups", async context => {
  context.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1_000 });
  let finish;
  const slow = new Promise(resolve => { finish = resolve; });
  const invoices = {
    issuedDuring: async ({ since }) => since === start
      ? { type: "loaded", records: [{ id: 1, active: true, totals: { paid: 100 } }] }
      : slow,
    getMany: context.mock.fn(async () => new Map()),
  };
  const pending = readReportInvoices({ invoices }, [
    { since: start, until: "2027-04-30" }, { since: "2027-05-01", until: "2027-08-31" },
  ], [{ invoiceIds: [1, 2, 3] }], 2_000);
  await Promise.resolve();
  context.mock.timers.tick(1_000);
  const matched = await pending;
  finish({ type: "loaded", records: [{ id: 2, active: true, totals: { paid: 100 } }] });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual([...matched.keys()], [1]);
  assert.equal(invoices.getMany.mock.callCount(), 0);
});
