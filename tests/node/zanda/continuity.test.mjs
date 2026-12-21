import assert from "node:assert/strict";
import { test } from "node:test";
import { createAppointmentsHandler } from "../../../api/analytics/appointments.ts";
import { createZandaClient } from "../../../src/server/zanda/client.ts";
import { practicePeriod } from "../../../src/shared/practicePeriod.ts";
import { appointmentsApiUrls, readAppointmentsRequest } from "../../../src/shared/zanda/api.ts";
import { readContinuityReport } from "../../../src/shared/zanda/continuity.ts";
import { readContinuityHistory } from "../../../src/shared/zanda/continuityHistory.ts";
import { createResponse } from "../support/http-response.mjs";

const period = practicePeriod("2027-01-01", "2027-01-07", "2027-01-08");
const query = Object.fromEntries(new URL(appointmentsApiUrls.continuity(period), "https://example.test").searchParams);
const initial = { flag: "Initial Appointment" };

function session(id, client, date, changes) {
  return {
    id: 90000 + id, date, startAt: "09:00", endAt: "09:50", isActive: true, attendanceState: "Completed",
    clients: [{ id: client, name: "private" }], invoices: [{ id: 70001 }], notes: "private", ...changes,
  };
}

async function reportFor(context, { rows, after = [], today = "2027-02-11" }) {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse(`${today}T12:00:00+08:00`) });
  const requests = [];
  const client = createZandaClient({ apiKey: "synthetic", fetch: async url => {
    const { pathname, searchParams } = new URL(url);
    const params = Object.fromEntries(searchParams);
    requests.push({ pathname, ...params });
    const records = params.dateFrom === "2027-01-08T00:00:00" ? after : rows;
    if (!records) return new Response("private error", { status: 503 });
    return Response.json({ items: records.map(data => ({ data })), pageSize: 100, hasNextPage: false },
      { headers: { "Content-Type": "application/vnd.zandaapi+json" } });
  } });
  const { result, response } = createResponse();
  await createAppointmentsHandler(() => client)({ method: "GET", query }, response);
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers["cache-control"], "private, no-store");
  assert.ok(requests.every(request => request.pathname === "/api/v1/appointments" && !request.clientId));
  assert.doesNotMatch(JSON.stringify(result.body), /private|clientId|appointmentId|invoiceId|notes|8100\d|900\d\d|70001/);
  const report = readContinuityReport(result.body, period.start, period.end);
  assert.ok(report);
  return { report, requests };
}

test("continuity accepts only a complete practice period with no client or billing selectors", context => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-07T16:00:00Z") });
  assert.deepEqual(readAppointmentsRequest(query), { type: "continuity", period });
  for (const change of [
    { end: "2027-01-08" }, { start: "2026-02-29" }, { start: "2026-10-07" }, { start: [period.start] },
    { continuity: "0" }, { client: "81001" }, { practice: "1" },
  ]) assert.equal(readAppointmentsRequest({ ...query, ...change }), null);
  assert.equal(readAppointmentsRequest(query, "cursor"), null);
});

test("continuity groups clients by the initial flag and pairs sessions across the boundary", async context => {
  const { report, requests } = await reportFor(context, {
    rows: [
      session(1, 81001, period.previousStart), session(2, 81001, "2026-12-28"),
      session(3, 81001, "2027-01-05"), session(4, 81001, period.end), session(4, 81001, period.end),
      session(5, 81002, period.start, initial), session(6, 81003, period.start),
      session(7, 81004, period.end, { flag: "Initial Appointment follow-up" }),
      session(8, 81005, period.previousEnd), session(9, 81002, period.end, { clients: [] }),
      session(10, 81002, period.previousStart, { endAt: "09:15" }),
      session(11, 81002, period.end, { clientCapacity: "Personal Appointment" }),
      session(12, 81003, period.previousEnd, { attendanceState: "No Show" }),
      session(13, 81003, period.end, { ...initial, attendanceState: "No Show" }),
    ],
    after: [
      session(14, 81001, "2027-01-08"), session(15, 81001, "2027-02-13", { attendanceState: "Pending" }),
      session(16, 81002, "2027-02-18", { attendanceState: "Confirmed" }),
      session(17, 81003, "2027-02-01", { attendanceState: "Pending" }),
      session(18, 81004, "2027-01-08", { attendanceState: "Cancelled" }), session(19, 81004, "2027-02-19"),
      session(20, 81005, "2027-01-20"),
    ],
  });
  assert.deepEqual(requests.map(r => [r.dateFrom, r.dateTo]).sort(), [
    ["2026-12-25T00:00:00", "2027-01-07T23:59:59"], ["2027-01-08T00:00:00", "2027-02-18T23:59:59"],
  ]);
  assert.deepEqual(report.current.frequency, [3, 1, 0, 0, 0]);
  assert.equal(report.current.unlinked, 1);
  assert.equal(report.previous.clients, 2);
  assert.equal(report.overlap, 1);
  assert.deepEqual(report.groups.continuing, { clients: 1, sessions: 2, repeat: 1 });
  assert.deepEqual(report.groups.initial, { clients: 1, sessions: 1, repeat: 0 });
  assert.deepEqual(report.groups.other, { clients: 2, sessions: 2, repeat: 0 });
  // Gaps of eight and two days end in January. The December-only pair is excluded.
  assert.deepEqual(report.gaps, { median: 5, counts: [1, 1, 0, 0, 0] });
  const { after } = report;
  assert.equal(after.continuing.attended, 1);
  assert.equal(after.initial.booked, 1);
  assert.equal(after.other.unresolved, 1);
  assert.equal(after.other.none, 1);
  assert.equal(after.absent.attended, 1);
  assert.equal(readContinuityReport({ report }, period.previousStart, period.previousEnd), undefined);
  after.continuing.booked++;
  assert.equal(readContinuityReport({ report }, period.start, period.end), undefined);
});

test("each period uses its first flagged session per client and observes exactly 28 days", async context => {
  const { report } = await reportFor(context, {
    rows: [
      session(1, 81001, period.previousStart, initial), session(2, 81001, "2026-12-26", initial),
      session(3, 81001, period.start, initial), session(4, 81001, "2027-01-02", initial),
      session(5, 81002, period.start, initial), session(6, 81003, period.start, initial),
      session(7, 81004, period.start, { ...initial, endAt: "09:15" }),
    ],
    after: [
      session(8, 81001, "2027-01-29"), session(9, 81002, "2027-01-30"),
      session(10, 81003, "2027-01-28", { attendanceState: "Pending" }),
    ],
  });
  assert.equal(report.overlap, 1);
  assert.equal(report.groups.continuing.clients, 0);
  assert.deepEqual(report.groups.initial, { clients: 3, sessions: 4, repeat: 1 });
  assert.deepEqual(report.after.initial, { attended: 2, booked: 0, unresolved: 1, none: 0 });
  assert.deepEqual(report.current.initials, {
    total: 3, observed: 2, second: 1, third: 1, recent: 0, recentReturned: 0, recentThird: 0, recentBooked: 0, incomplete: 1,
  });
  assert.equal(report.previous.initials.total, 1);
  assert.equal(report.previous.initials.third, 1);
});

test("the first flag can follow an unflagged visit and requires no per-client history reads", async context => {
  const rows = Array.from({ length: 45 }, (_, i) => session(i, 81001 + i, period.start));
  rows.push(session(46, 81001, period.end, { flag: " initial appointment ", endAt: "09:30" }));
  const { report, requests } = await reportFor(context, { rows });
  assert.equal(requests.length, 2);
  assert.equal(report.groups.other.clients, 44);
  assert.deepEqual(report.groups.initial, { clients: 1, sessions: 2, repeat: 1 });
  assert.equal(report.current.initials.second, 0);
  assert.equal(readContinuityReport({ report: { ...report, overlap: 1 } }, period.start, period.end), undefined);
});

test("an early return stays separate from clients with 28 complete Perth days of follow-up", async context => {
  const { report } = await reportFor(context, {
    today: "2027-01-29",
    rows: [session(1, 81001, period.start, initial), session(2, 81001, period.end), session(3, 81002, period.end, initial)],
    after: [session(4, 81001, "2027-01-10"), session(5, 81002, "2027-02-01", { attendanceState: "Pending" })],
  });
  assert.deepEqual(report.current.initials, {
    total: 2, observed: 0, second: 0, third: 0, recent: 2, recentReturned: 1, recentThird: 1, recentBooked: 1, incomplete: 0,
  });
});

test("a failed follow-up read cannot imply nobody returned", async context => {
  const { report } = await reportFor(context, {
    rows: [session(1, 81001, period.start, initial)], after: null,
  });
  assert.equal(report.after, null);
  assert.equal(report.current.initials.incomplete, 1);
  assert.equal(report.current.initials.observed, 0);
  assert.equal(report.groups.initial.clients, 1);
});

test("empty periods have no median or initial clients", async context => {
  const { report } = await reportFor(context, { rows: [] });
  assert.equal(report.current.clients, 0);
  assert.equal(report.previous.clients, 0);
  assert.equal(report.gaps.median, null);
  assert.equal(report.groups.initial.clients, 0);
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
    return Response.json({
      items: records.slice(offset, offset + 1).map(data => ({ data })),
      pageSize: 1, hasNextPage: records.length > offset + 1, nextCursor: String(offset + 1),
    }, { headers: { "Content-Type": "application/vnd.zandaapi+json" } });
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
