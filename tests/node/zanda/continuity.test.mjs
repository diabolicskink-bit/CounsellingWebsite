import assert from "node:assert/strict";
import { test } from "node:test";
import { createAppointmentsHandler } from "../../../api/analytics/appointments.ts";
import { createZandaClient } from "../../../src/server/zanda/client.ts";
import { shiftDateKey } from "../../../src/shared/dates.ts";
import { appointmentsApiUrls, readAppointmentsRequest } from "../../../src/shared/zanda/api.ts";
import { readContinuityReport, recentCount, retentionTotals, secondVisitsByDay } from "../../../src/shared/zanda/continuity.ts";
import { readContinuityHistory } from "../../../src/shared/zanda/continuityHistory.ts";
import { createResponse } from "../support/http-response.mjs";
import { zandaPage } from "../support/zanda-responses.mjs";

const period = { start: "2027-01-01", end: "2027-01-31" };
const query = Object.fromEntries(new URL(appointmentsApiUrls.continuity(period), "https://example.test").searchParams);
const initial = { flag: "Initial Appointment" };

function session(id, client, date, changes) {
  return {
    id: 90000 + id, date, startAt: "09:00", endAt: "09:50", isActive: true, attendanceState: "Completed",
    clients: [{ id: client, name: "private" }], invoices: [{ id: 70001 }], notes: "private", ...changes,
  };
}

async function reportFor(context, rows, { today = "2027-08-01", selection = period, failSince } = {}) {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse(`${today}T12:00:00+08:00`) });
  const requests = [];
  const client = createZandaClient({ apiKey: "synthetic", fetch: async url => {
    const { pathname, searchParams } = new URL(url);
    assert.equal(pathname, "/api/v1/appointments");
    assert.equal(searchParams.has("clientId"), false);
    const since = searchParams.get("dateFrom").slice(0, 10);
    const until = searchParams.get("dateTo").slice(0, 10);
    requests.push({ since, until });
    if (since === failSince) return new Response("private error", { status: 503 });
    return zandaPage(rows.filter(row => row.date >= since && row.date <= until));
  } });
  const { result, response } = createResponse();
  await createAppointmentsHandler(() => client)({ method: "GET", query: { ...query, ...selection } }, response);
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers["cache-control"], "private, no-store");
  assert.doesNotMatch(JSON.stringify(result.body), /private|clientId|appointmentId|invoiceId|notes|8100\d|900\d\d|70001/);
  const report = readContinuityReport(result.body, selection.start, selection.end);
  assert.ok(report);
  return { report, requests };
}

test("retention takes calendar months through yesterday in Perth and rejects extra selectors", context => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-31T16:00:00Z") });
  assert.deepEqual(readAppointmentsRequest(query), { type: "continuity", period });
  for (const change of [
    { end: "2027-02-01" }, { end: "2027-01-30" }, { start: "2026-01-01" }, { start: [period.start] },
    { start: "2027-01-02" }, { continuity: "1" }, { client: "81001" }, { practice: "1" },
  ]) assert.equal(readAppointmentsRequest({ ...query, ...change }), null);
  assert.equal(readAppointmentsRequest(query, "cursor"), null);
});

test("one completed flag per profile starts the clock, even after earlier visits or across months", async context => {
  const selection = { ...period, end: "2027-02-28" };
  const { report, requests } = await reportFor(context, [
    session(1, 81001, period.start),
    session(2, 81001, period.end, { flag: " INITIAL appointment " }),
    session(2, 81001, period.end, initial),
    session(3, 81001, "2027-02-28", initial),
    session(4, 81002, "2027-02-01", initial),
    session(5, 81003, period.start, { flag: "Initial Appointment follow-up" }),
    session(6, 81004, period.start, { ...initial, clientCapacity: "Personal Appointment" }),
    session(7, 81005, period.start, { ...initial, endAt: "09:29" }),
    session(8, 81006, period.start, { ...initial, attendanceState: "No Show" }),
    session(9, 81007, period.start, { ...initial, attendanceState: "Confirmed" }),
    session(10, 81008, period.start, { ...initial, clients: [{ id: 81008 }, { id: 81009 }] }),
    session(11, 81001, "2027-03-01"),
  ], { selection, today: "2027-09-01" });
  assert.equal(report.unlinked, 1);
  assert.equal(report.unresolvedStarts, 1);
  assert.equal(requests.length, 3);
  assert.equal(report.through, shiftDateKey("2027-02-01", 180));
  const [short, standard] = report.windows;
  assert.deepEqual(short.months.map(m => m.reached), [[1, 1, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0]]);
  assert.deepEqual(retentionTotals(standard.months).reached, [2, 1, 1, 0, 0, 0]);
  assert.equal(standard.medianRepeatDays, 29);
  assert.equal(readContinuityReport({ report }, period.start, period.end), undefined);
});

test("the return path observes exact day boundaries, repeated missed bookings and visits beyond session six", async context => {
  const at = day => shiftDateKey(period.start, day);
  const { report } = await reportFor(context, [
    session(1, 81001, at(0), initial), session(2, 81001, at(2), { attendanceState: "Cancelled" }),
    session(3, 81001, at(4), { attendanceState: "No Show" }), session(4, 81001, at(7)),
    session(5, 81001, at(9), { attendanceState: "Rescheduled" }),
    ...[14, 21, 28, 49, 90].map((day, i) => session(i + 6, 81001, at(day))),
    session(12, 81002, at(0), initial), session(13, 81002, at(29)),
    session(14, 81002, at(34), { attendanceState: "Late Cancellation" }),
    session(15, 81003, at(0), initial), session(16, 81003, at(90)), session(17, 81003, at(91)),
    session(18, 81004, at(0), initial), session(19, 81004, at(180)),
    session(20, 81005, at(0), initial), session(21, 81005, at(181)),
    session(22, 81005, at(14), { attendanceState: "No Show" }),
  ]);
  const [short, standard, long] = report.windows;
  assert.deepEqual(short.months[0].reached, [5, 1, 1, 1, 1, 0]);
  assert.deepEqual(standard.months[0].reached, [5, 3, 1, 1, 1, 1]);
  assert.deepEqual(long.months[0].reached, [5, 4, 2, 1, 1, 1]);
  assert.equal(standard.medianRepeatDays, 90);
  assert.deepEqual(standard.steps[0], { medianWait: 29, waits: [1, 0, 0, 1, 1, 0], interrupted: 2, resumed: 1 });
  assert.deepEqual(standard.steps[1], { medianWait: 7, waits: [1, 0, 0, 0, 0, 0], interrupted: 1, resumed: 0 });
  assert.equal(long.steps[0].medianWait, 59.5);
  assert.equal(long.steps[1].medianWait, 4);
  assert.deepEqual(secondVisitsByDay(long), [{ day: 28, count: 1 }, { day: 90, count: 3 }, { day: 180, count: 4 }]);
});

test("matched return checkpoints exclude newer starters even when their shorter results are known", async context => {
  const { report } = await reportFor(context, [
    session(1, 81001, period.start, initial), session(2, 81001, "2027-03-01"),
    session(3, 81002, period.end, initial), session(4, 81002, "2027-02-10"),
  ], { today: "2027-04-05" });
  const [short, standard] = report.windows;
  assert.deepEqual(secondVisitsByDay(short), [{ day: 28, count: 1 }]);
  assert.deepEqual(secondVisitsByDay(standard), [{ day: 28, count: 0 }, { day: 90, count: 1 }]);
});

test("recent starters have their own live diary, including today's visits and the final day of six weeks", async context => {
  const today = "2027-02-01";
  const { report, requests } = await reportFor(context, [
    session(1, 81001, "2027-01-03", initial), session(2, 81002, "2027-01-04", initial),
    session(3, 81003, period.end, initial), session(4, 81004, "2027-01-29", initial),
    session(5, 81005, period.end, initial), session(6, 81006, period.end, initial),
    session(7, 81002, today), session(8, 81003, shiftDateKey(today, 41), { attendanceState: "Confirmed" }),
    session(9, 81004, shiftDateKey(today, 42), { attendanceState: "Confirmed" }),
    session(10, 81005, today, { attendanceState: "Pending" }),
    session(11, 81006, today, { startAt: "14:00", endAt: "15:00", attendanceState: "Confirmed" }),
    session(12, 81004, today, { startAt: "15:00", endAt: "16:00", attendanceState: "Cancelled" }),
  ], { today });
  assert.deepEqual(requests.at(-1), { since: today, until: shiftDateKey(today, 41) });
  const [short, standard] = report.windows;
  assert.deepEqual(short.months[0].recent, { returned: 1, booked: 2, waiting: 1, waitingSinceCutoff: 1, unknown: 1 });
  assert.deepEqual(short.months[0].reached, [1, 0, 0, 0, 0, 0]);
  assert.equal(recentCount(standard.months[0].recent), 6);
  assert.equal(standard.steps[0].medianWait, null);
});

test("unconfirmed attendance affects only the windows that contain it", async context => {
  const { report } = await reportFor(context, [
    session(1, 81001, period.start, initial), session(2, 81001, "2027-02-01", { attendanceState: "Pending" }),
  ]);
  assert.deepEqual(report.windows.map(w => w.months[0].incomplete), [0, 1, 1]);
  assert.deepEqual(report.windows.map(w => w.months[0].reached[0]), [1, 0, 0]);
});

test("a failed extension preserves complete windows and leaves recent outcomes unknown", async context => {
  const { report, requests } = await reportFor(context, [
    session(1, 81001, period.start, initial), session(2, 81002, period.end, initial),
  ], { today: "2027-02-10", failSince: "2027-02-01" });
  assert.equal(report.followUpUnavailable, true);
  assert.equal(requests.length, 2);
  assert.deepEqual(report.windows[0].months[0], {
    month: "2027-01", starts: 2, incomplete: 0,
    recent: { returned: 0, booked: 0, waiting: 0, waitingSinceCutoff: 0, unknown: 1 }, reached: [1, 0, 0, 0, 0, 0],
  });
  assert.deepEqual(report.windows[1].months[0].recent, { returned: 0, booked: 0, waiting: 0, waitingSinceCutoff: 0, unknown: 2 });
});

test("a failed diary read cannot imply a client is unbooked", async context => {
  const { report } = await reportFor(context, [session(1, 81001, period.end, initial)],
    { today: "2027-02-01", failSince: "2027-02-01" });
  assert.equal(report.diaryUnavailable, true);
  assert.deepEqual(report.windows[0].months[0].recent, { returned: 0, booked: 0, waiting: 0, waitingSinceCutoff: 0, unknown: 1 });
});

test("no starts need no lookahead and the browser rejects inconsistent counts", async context => {
  const { report, requests } = await reportFor(context, [session(1, 81001, period.start)]);
  assert.equal(requests.length, 1);
  assert.equal(report.windows[1].medianRepeatDays, null);
  for (const corrupt of [
    w => w.steps[0].waits[0]++, w => w.months[0].reached[1]++, w => w.months[0].recent.booked++,
    w => w.months[0].starts++, w => w.steps[0].resumed++, w => w.days++, w => w.months.pop(),
  ]) {
    const copy = structuredClone(report);
    corrupt(copy.windows[0]);
    assert.equal(readContinuityReport({ report: copy }, period.start, period.end), undefined);
  }
});

test("history allows up to twelve calendar months through yesterday in Perth, independently of the Practice dates", context => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2028-03-01T00:00:00+08:00") });
  const annual = { continuity: "history", start: "2027-03-01", end: "2028-02-29" };
  assert.deepEqual(readAppointmentsRequest(annual), {
    type: "continuityHistory", period: { start: annual.start, end: annual.end },
  });
  for (const change of [
    { start: "2027-02-01" }, { end: "2028-02-28" }, { end: "2028-03-01" }, { start: "2027-03-02" },
    { start: ["2027-03-01"] }, { start: "2028-03-01" }, { continuity: "current" }, { continuity: "1" },
    { id: "33" }, { client: "33" }, { practice: "1" },
  ]) assert.equal(readAppointmentsRequest({ ...annual, ...change }), null);
  assert.equal(readAppointmentsRequest(annual, "cursor"), null);
});

test("a year of paged appointment and invoice reads reaches the dashboard as anonymous monthly totals", async context => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-21T08:00:00+08:00") });
  const selection = { start: "2026-01-01", end: "2026-12-20" };
  const url = new URL(appointmentsApiUrls.continuityHistory(selection), "https://example.test");
  const visits = [
    session(1, 81001, "2026-01-09", initial), session(2, 81001, "2026-01-23"),
    session(3, 81002, "2026-12-20", initial),
  ].map((row, i) => ({ ...row, invoices: [{ id: 70001 + i }] }));
  const invoices = visits.map(({ id, invoices, date }) => ({
    id: invoices[0].id, isActive: true, invoiceDate: date, invoiceNumber: "private",
    appointment: { id }, totalCharges: 200, totalPayments: 150,
  }));
  const requests = [];
  const client = createZandaClient({ apiKey: "synthetic", fetch: async address => {
    const { pathname, searchParams } = new URL(address);
    requests.push(pathname);
    const appointments = pathname === "/api/v1/appointments";
    const since = searchParams.get(appointments ? "dateFrom" : "invoiceDateFrom").slice(0, 10);
    const until = searchParams.get(appointments ? "dateTo" : "invoiceDateTo").slice(0, 10);
    const records = (appointments ? visits : invoices).filter(item => {
      const date = item.date ?? item.invoiceDate;
      return date >= since && date <= until;
    });
    const offset = Number(searchParams.get("cursor"));
    const more = records.length > offset + 1;
    return zandaPage(records.slice(offset, offset + 1), more ? String(offset + 1) : undefined, 1);
  } });
  const { result, response } = createResponse();
  await createAppointmentsHandler(() => client)({ method: "GET", query: Object.fromEntries(url.searchParams) }, response);
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers["cache-control"], "private, no-store");
  assert.ok(requests.every(path => ["/api/v1/appointments", "/api/v1/invoices"].includes(path)));
  assert.doesNotMatch(JSON.stringify(result.body), /private|clientId|appointmentId|invoiceId|notes|8100\d|9000\d|7000\d/);
  const report = readContinuityHistory(result.body, selection.start, selection.end);
  assert.equal(report.months.length, 12);
  assert.equal(report.totals.invoiced, 60000);
  assert.equal(report.totals.clients, 2);
  assert.equal(report.lifespan.observed, 1);
  assert.equal(report.lifespan.recent, 1);
  assert.equal(report.lifespan.frequency[0], 0);
  assert.equal(report.lifespan.invoiced, 40000);
});
