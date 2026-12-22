import assert from "node:assert/strict";
import { test } from "node:test";
import { createAppointmentsHandler } from "../../../api/analytics/appointments.ts";
import {
  attendanceRate, feeChange, sumDays, totalFigures, trendBuckets, weekdayTotals,
} from "../../../src/dashboard/practice/report/reportNumbers.ts";
import { monthRange, reportPeriods, reportSearch, reportView } from "../../../src/dashboard/practice/report/reportNavigation.ts";
import { createZandaClient } from "../../../src/server/zanda/client.ts";
import { practicePeriod } from "../../../src/shared/practicePeriod.ts";
import { appointmentsApiUrls, readAppointmentsRequest } from "../../../src/shared/zanda/api.ts";
import { readPracticeReport } from "../../../src/shared/zanda/practiceReport.ts";
import { createResponse } from "../support/http-response.mjs";
import { zandaPage, zandaResponse } from "../support/zanda-responses.mjs";

const period = practicePeriod("2027-01-01", "2027-01-07", "2027-01-08");
const query = Object.fromEntries(new URL(appointmentsApiUrls.practice(period), "https://example.test").searchParams);
const booking = {
  date: period.start, startAt: "09:00", endAt: "09:50", isActive: true, attendanceState: "Completed",
  clients: [{ id: 42 }], invoices: null, notes: "private",
};
const invoice = { isActive: true, totalCharges: "160.50", totalPayments: 100, invoiceItems: [{ name: "Individual" }] };

async function reportFor(context, fixtures) {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-07T23:00:00Z") });
  const paths = [];
  const client = createZandaClient({ apiKey: "synthetic", fetch: async url => {
    const path = new URL(url).pathname.slice("/api/v1/".length);
    paths.push(path);
    const rows = fixtures[path];
    if (!rows) return new Response("private error", { status: 503 });
    return Array.isArray(rows) ? zandaPage(rows) : zandaResponse({ data: rows });
  } });
  const { result, response } = createResponse();
  await createAppointmentsHandler(() => client)({ method: "GET", query }, response);
  assert.equal(result.headers["cache-control"], "private, no-store");
  assert.equal(result.statusCode, 200);
  assert.doesNotMatch(JSON.stringify(result.body), /private|clientId|invoiceId|notes|appointmentId/);
  const report = readPracticeReport(result.body, period.start, period.end);
  assert.ok(report);
  return { ...report, paths };
}

test("practice compares complete Perth dates only and rejects mixed queries", context => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-07T16:00:00Z") });
  assert.deepEqual(readAppointmentsRequest(query), {
    type: "practice", period: { start: period.start, end: period.end, days: 7, previousStart: "2026-12-25", previousEnd: "2026-12-31" },
  });
  for (const change of [
    { end: "2027-01-08" }, { start: "2026-02-29" }, { start: "2026-10-07" }, { start: period.end, end: period.start },
    { start: [period.start] }, { practice: "0" }, { client: "42" },
  ]) assert.equal(readAppointmentsRequest({ ...query, ...change }), null);
  assert.equal(readAppointmentsRequest(query, "cursor"), null);
});

test("session fees follow the session, cash follows receipt and ambiguous items stay separate", async context => {
  const { current, previous, continuing, paths } = await reportFor(context, {
    appointments: [
      { ...booking, id: 1, date: period.previousEnd, invoices: [{ id: 101 }] },
      { ...booking, id: 2, invoices: [{ id: 102 }, { id: 102 }] },
      { ...booking, id: 2, invoices: [{ id: 102 }] },
      { ...booking, id: 3, date: period.end, invoices: [{ id: 103 }] },
      { ...booking, id: 4, clients: [{ id: 43 }], invoices: [{ id: 104 }] },
    ],
    invoices: [
      { ...invoice, id: 101, appointment: { id: 1 }, totalPayments: 160.50 },
      { ...invoice, id: 102, appointment: { id: 2 } },
      { ...invoice, id: 103, invoiceItems: [{ name: "Counselling" }], totalCharges: 220, totalPayments: 225 },
      { ...invoice, id: 104, invoiceItems: [{ name: "Couple" }, { name: "Individual" }] },
      { ...invoice, id: 105 },
    ],
    "client-profiles/42": { id: 42, firstName: "private", customCategory: { name: "Couples counselling" } },
    payments: [
      { id: 901, isActive: true, receivedAt: "2027-01-03", total: 160.50, invoices: [{ id: 101 }] },
      { id: 902, isActive: true, receivedAt: period.previousStart, total: 40 },
    ],
  });
  assert.deepEqual(paths.filter(path => path.startsWith("client-profiles")), ["client-profiles/42"]);
  assert.deepEqual(current.mix.individual, {
    held: 1, minutes: 50, invoiced: 16050, paid: 10000, owing: 6050, credit: 0, withoutInvoice: 0, unchecked: 0,
  });
  assert.equal(current.fromProfile, 1);
  assert.equal(current.mix.couples.credit, 500);
  assert.equal(current.mix.other.held, 1);
  assert.equal(totalFigures(current).owing, 12100);
  assert.equal(sumDays(current.days, "invoiced"), 54100);
  assert.equal(current.days[2].received, 16050);
  assert.equal(sumDays(previous.days, "received"), 4000);
  assert.equal(previous.days[6].invoiced, 16050);
  assert.deepEqual(current.clients, { once: 1, twice: 1, more: 0, initial: 0, unlinked: 0 });
  assert.equal(continuing, 1);
  const report = { current, previous, continuing, start: period.start, end: period.end };
  assert.equal(readPracticeReport({ report }, period.previousStart, period.previousEnd), undefined);
  current.mix.couples.owing++;
  assert.equal(readPracticeReport({ report }, period.start, period.end), undefined);
});

test("only the appointment flag marks an initial client, even with a distinct initial invoice item", async context => {
  const initial = { ...booking, flag: "Initial Appointment" };
  const { current, previous, continuing } = await reportFor(context, {
    appointments: [
      { ...booking, id: 1, date: period.previousStart, invoices: [{ id: 101 }] },
      { ...initial, id: 2 },
      { ...initial, id: 3, date: period.end },
      { ...booking, id: 4, clients: [{ id: 43 }], invoices: [{ id: 102 }] },
      { ...initial, id: 5, clients: [{ id: 44 }], attendanceState: "No Show" },
    ],
    invoices: [
      { ...invoice, id: 101, invoiceItems: [{ name: "Initial individual counselling" }] },
      { ...invoice, id: 102, invoiceItems: [{ name: "Initial couples counselling" }] },
    ],
    "client-profiles/42": { id: 42, customCategory: { name: "Individual" } },
    payments: [],
  });
  assert.equal(previous.clients.initial, 0);
  assert.equal(previous.mix.individual.invoiced, 16050);
  assert.equal(current.clients.initial, 1);
  assert.equal(current.mix.individual.withoutInvoice, 2);
  assert.equal(current.mix.couples.invoiced, 16050);
  assert.equal(continuing, 1);
});

test("attendance separates shorter sessions, cancellations and missing outcomes from missed time", async context => {
  const { current, previous } = await reportFor(context, {
    appointments: [
      { ...booking, id: 1, clients: [], endAt: "09:30" },
      { ...booking, id: 2, endAt: "09:15" },
      { ...booking, id: 3, attendanceState: "Late Cancellation" },
      { ...booking, id: 4, attendanceState: "No Show" },
      { ...booking, id: 5, attendanceState: "Cancelled" },
      { ...booking, id: 6, attendanceState: "Confirmed" },
      { ...booking, id: 7, attendanceState: "Rescheduled" },
      { ...booking, id: 8, clientCapacity: "Personal Appointment" },
      { ...booking, id: 9, isActive: false },
    ], payments: [],
  });
  assert.equal(attendanceRate(current), 33);
  assert.equal(attendanceRate(previous), null);
  assert.deepEqual(weekdayTotals(period.start, current.days)[4], { label: "Fri", held: 1, missed: 2 });
  assert.deepEqual([current.short, current.late, current.noShows, current.cancelled, current.unresolved], [1, 1, 1, 1, 1]);
  assert.equal(current.missedMinutes, 100);
  assert.equal(current.clients.unlinked, 1);
  assert.equal(current.mix.other.withoutInvoice, 1);
  assert.equal(sumDays(current.days, "received"), 0);
});

test("a shared invoice needs a matching backlink and unavailable payments never appear as zero", async context => {
  const { current } = await reportFor(context, {
    appointments: [1, 2, 3].map(id => ({ ...booking, clients: [], id, invoices: id === 3 ? undefined : [{ id: 11 }] })),
    invoices: [{ ...invoice, id: 11, appointment: { id: 1 } }],
  });
  assert.equal(current.mix.individual.invoiced, 16050);
  assert.equal(current.mix.other.unchecked, 2);
  assert.equal(totalFigures(current).withoutInvoice, 0);
  assert.equal(sumDays(current.days, "invoiced"), null);
  assert.equal(sumDays(current.days, "received"), null);
  assert.equal(sumDays(current.days, "held"), 3);
});

test("long comparisons keep the last partial week aligned and preserve unavailable amounts", () => {
  const days = Array.from({ length: 32 }, () => ({ received: 100 }));
  const prior = days.map(() => ({ received: -20 }));
  prior[3].received = null;
  const buckets = trendBuckets(days, prior, "received");
  assert.deepEqual(buckets[0], { start: 0, end: 6, current: 700, previous: null });
  assert.deepEqual(buckets.at(-1), { start: 28, end: 31, current: 400, previous: -80 });
});

test("fee changes reconcile to the cent and exclude periods with missing invoice checks or unbilled sessions", () => {
  const current = { held: 5, invoiced: 90000, unchecked: 0, withoutInvoice: 0 };
  const previous = { ...current, held: 3, invoiced: 50000 };
  assert.deepEqual(feeChange(current, previous), {
    average: 18000, previousAverage: 16667, volume: 33333, fee: 6667,
  });
  assert.equal(feeChange({ ...current, unchecked: 1 }, previous), null);
  assert.equal(feeChange(current, { ...previous, withoutInvoice: 1 }), null);
  assert.equal(feeChange(current, { ...previous, held: 0 }), null);
});

test("report links keep separate calendars and month-to-date follows Perth rollover without resetting the range", () => {
  const params = new URLSearchParams("view=retention&from=2027-12-01&to=2028-02-20&days=180");
  const target = reportSearch(params, { view: "summary", start: period.start, end: period.end });
  const next = new URLSearchParams(target);
  assert.equal(reportView(next), "summary");
  assert.equal(next.get("days"), "180");
  assert.deepEqual(reportPeriods(next, "2028-02-23").period, period);
  assert.deepEqual(reportPeriods(next, "2028-02-23").history, { start: "2027-12-01", end: "2028-02-22" });
  assert.deepEqual(reportPeriods(next, "2028-03-04").history, { start: "2027-12-01", end: "2028-02-29" });
  assert.equal(monthRange("2027-01", "2028-01", "2028-02-01"), null);
  assert.equal(monthRange("2028-02", "2028-02", "2028-02-01"), null);
});
