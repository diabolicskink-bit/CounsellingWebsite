import assert from "node:assert/strict";
import { test } from "node:test";
import { createAppointmentsHandler } from "../../../api/analytics/appointments.ts";
import { followUpDetail } from "../../../src/dashboard/practice/clients/followUpLabels.ts";
import { clientFilter, clientsPath, matchesName, rosterLists } from "../../../src/dashboard/practice/clients/rosterFilters.ts";
import { createZandaClient } from "../../../src/server/zanda/client.ts";
import { shiftDateKey } from "../../../src/shared/dates.ts";
import { appointmentsApiUrls, readAppointmentsRequest } from "../../../src/shared/zanda/api.ts";
import { readyForFollowUp, readCaseloadSummary, readCurrentContinuity } from "../../../src/shared/zanda/currentContinuity.ts";
import { createResponse } from "../support/http-response.mjs";
import { zandaPage, zandaResponse } from "../support/zanda-responses.mjs";

const today = "2027-01-03";
const day = offset => shiftDateKey(today, offset);
const query = Object.fromEntries(new URL(appointmentsApiUrls.currentContinuity, "https://example.test").searchParams);
const initial = { flag: "Initial Appointment" };
const upcoming = { attendanceState: "Confirmed" };

function session(id, client, offset, extra) {
  return {
    id, isActive: true, attendanceState: "Completed", date: day(offset), startAt: "09:00", endAt: "09:50",
    clients: [{ id: client, name: `Client ${client}` }], notes: "private", invoices: [{ id: 81234 }], ...extra,
  };
}

async function request(context, sessions, { failList, time = "00:15", slowProfiles = false, failProfile, statuses = {} } = {}) {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse(`${today}T${time}:00+08:00`) });
  const paths = [];
  const client = createZandaClient({ apiKey: "synthetic", fetch: async url => {
    const { pathname, searchParams } = new URL(url);
    paths.push(pathname);
    assert.ok(!searchParams.has("clientId"));
    if (pathname === "/api/v1/appointments") {
      if (failList && searchParams.get("dateFrom").startsWith(day(failList))) return new Response(null, { status: 503 });
      return zandaPage(sessions);
    }
    const id = Number(pathname.split("/").pop());
    if (slowProfiles && id === 1) context.mock.timers.tick(20_000);
    if (id === failProfile) return new Response("private", { status: 503 });
    return zandaResponse({ data: { id, preferredName: `Client ${id}`, emailAddress: "private", alertNote: "private",
      customStatus: statuses[id] ? { name: statuses[id] } : null } });
  } });
  const { result, response } = createResponse();
  await createAppointmentsHandler(() => client)({ method: "GET", query }, response);
  assert.equal(result.headers["cache-control"], "private, no-store");
  assert.doesNotMatch(JSON.stringify(result.body), /private|clientId|81234|notes|emailAddress|alertNote/);
  if (failList === -41) {
    assert.equal(result.statusCode, 502);
    assert.equal(readCurrentContinuity(result.body), undefined);
    return;
  }
  assert.equal(result.statusCode, 200);
  const report = readCurrentContinuity(result.body);
  assert.ok(report);
  return { report, paths, client };
}

test("live continuity cannot accept a profile, cursor or date selector", () => {
  assert.deepEqual(readAppointmentsRequest(query), { type: "currentContinuity" });
  assert.equal(readAppointmentsRequest(query, "cursor"), null);
  assert.equal(readAppointmentsRequest({ ...query, client: "1" }), null);
  assert.equal(readAppointmentsRequest({ ...query, start: day(-8), end: day(-1) }), null);
});

test("Overview shares follow-up and coverage without requesting or returning booked profiles", async context => {
  const { report, client, paths } = await request(context, [
    session(1, 11, -4), session(2, 12, -2), session(3, 12, 2, upcoming), session(4, 13, 1, upcoming),
    session(5, 14, -1, { attendanceState: "No Show" }), session(6, 15, -5),
  ], { statuses: { 15: "Closed" } });
  paths.length = 0;
  const { result, response } = createResponse();
  const url = new URL(appointmentsApiUrls.caseloadSummary, "https://example.test");
  await createAppointmentsHandler(() => client)({
    method: "GET", query: Object.fromEntries(url.searchParams), headers: { "x-zanda-refresh": "1" },
  }, response);
  const overview = readCaseloadSummary(result.body);
  assert.equal(result.statusCode, 200);
  assert.equal(overview.active, report.active);
  assert.equal(overview.oneBooking, report.oneBooking);
  assert.deepEqual(overview.review, report.review.map(row => ({ ...row, statusCheck: null })));
  assert.deepEqual(overview.review.map(row => row.name), ["Client 11", "Client 14"]);
  assert.deepEqual(overview.review.map(row => readyForFollowUp(row, today)), [true, false]);
  assert.doesNotMatch(followUpDetail(overview.review[1], today), /last seen/i);
  assert.equal(readCurrentContinuity(result.body), undefined);
  assert.doesNotMatch(JSON.stringify(overview), /Client (12|13|15)|"booked"/);
  assert.ok(!paths.some(path => /profiles\/(12|13)$/.test(path)));
});

test("booking coverage follows recent clients while the six-week diary includes all booked clients", async context => {
  const { report, paths } = await request(context, [
    session(1, 1, -41, initial), session(2, 1, 41, upcoming), session(2, 1, 41, upcoming),
    session(3, 2, -42), session(4, 2, 0, { ...upcoming, ...initial }),
    session(5, 3, -8, initial), session(6, 3, -7, initial),
    session(7, 3, -1, { ...upcoming, startAt: "23:30", endAt: "00:30" }),
    session(8, 3, 6, upcoming), session(9, 3, 7, upcoming), session(10, 3, 42, upcoming),
    session(11, 4, -1, { endAt: "09:30" }), session(12, 4, 1, { attendanceState: "Cancelled" }),
    session(13, 4, 2, { attendanceState: "Rescheduled" }), session(14, 4, 3, { ...upcoming, endAt: "09:15" }),
    session(15, 4, 4, { ...upcoming, clientCapacity: "Personal Appointment" }),
    session(16, 5, -1, { clients: [] }), session(17, 5, 1, { ...upcoming, clients: [{ id: 5 }, { id: 6 }] }),
  ]);
  assert.deepEqual(paths, [
    "/api/v1/appointments", "/api/v1/appointments",
    "/api/v1/client-profiles/4", "/api/v1/client-profiles/3", "/api/v1/client-profiles/2", "/api/v1/client-profiles/1",
  ]);
  assert.deepEqual([report.since, report.today, report.until], [day(-41), today, day(41)]);
  assert.deepEqual([report.active, report.unbooked, report.oneBooking, report.multipleBookings], [3, 1, 1, 1]);
  assert.deepEqual([report.initial, report.initialOnly, report.initialBooked], [2, 1, 1]);
  assert.deepEqual(report.weeks.map(week => [week.initial, week.other, week.clients]), [
    [1, 2, 2], [0, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 1, 1],
  ]);
  assert.equal(report.unlinked, 2);
  assert.deepEqual(report.review.map(row => row.name), ["Client 4"]);
  assert.deepEqual(report.booked.map(row => [
    row.name, row.appointmentId, row.next, row.startAt, row.upcoming, row.lastSeen, row.firstSession, row.awaitingSecond,
  ]), [
    ["Client 3", 7, day(-1), "23:30", 3, day(-7), false, false],
    ["Client 2", 4, today, "09:00", 1, day(-42), true, false],
    ["Client 1", 2, day(41), "09:00", 1, day(-41), false, true],
  ]);
  assert.doesNotMatch(JSON.stringify(report), /Client [56]/);
  assert.equal(readCurrentContinuity({ report: { ...report, booked: report.booked.slice(2) } }), undefined);
  // A missing first visit would leave the recent-attendee counts intact but make name search incomplete.
  assert.equal(readCurrentContinuity({ report: { ...report, booked: report.booked.filter(row => !row.firstSession) } }), undefined);
  const tampered = report.booked.map((row, i) => i ? row : { ...row, upcoming: 0 });
  assert.equal(readCurrentContinuity({ report: { ...report, booked: tampered } }), undefined);
  assert.equal(readCurrentContinuity({ report: { ...report, active: 4 } }), undefined);
  assert.equal(readCurrentContinuity({ report: { ...report, weeks: report.weeks.slice(1) } }), undefined);
});

test("every unbooked completion is visible, with separate reasons for interruptions and no claims about unresolved outcomes", async context => {
  const { report, paths } = await request(context, [
    session(1, 1, -7, initial), session(2, 2, -6, initial),
    session(3, 3, -86), session(4, 3, -58), session(5, 3, -30),
    session(6, 4, -28), session(7, 4, -21), session(8, 4, -14),
    session(9, 5, -28), session(10, 6, -27),
    session(11, 7, -9, initial), session(12, 7, -5, { attendanceState: "Late Cancellation" }),
    session(13, 8, -3, { attendanceState: "No Show" }),
    session(14, 9, -3, { attendanceState: "Cancelled" }), session(15, 9, 1, upcoming),
    session(16, 10, -35), session(17, 10, -10, { attendanceState: "Pending" }),
    session(18, 11, -9, { attendanceState: "No Show" }), session(19, 11, -2),
  ]);
  assert.deepEqual(report.review.map(row => [row.reason, row.appointmentId, row.daysSince, row.usualGap]), [
    ["unbooked", 5, 30, 28], ["unbooked", 9, 28, null], ["unbooked", 10, 27, null], ["unbooked", 8, 14, 7],
    ["initial", 1, 7, null], ["initial", 2, 6, null], ["cancelled", 12, 5, null],
    ["missed", 13, 3, null], ["unbooked", 19, 2, null],
  ]);
  const cancelled = report.review.find(row => row.reason === "cancelled");
  assert.equal(cancelled.lastCompleted, day(-9));
  assert.equal(cancelled.awaitingSecond, true);
  assert.equal(report.review.find(row => row.reason === "missed").lastCompleted, null);
  assert.equal(report.unresolved, 1);
  assert.deepEqual(report.booked.map(row => row.name), ["Client 9"]);
  const lists = rosterLists(report.review, report.booked, today);
  const filter = new URL(clientsPath("second"), "https://example.test").searchParams.get("filter");
  assert.deepEqual(lists[clientFilter(filter)].map(row => row.appointmentId), [1, 2, 12]);
  assert.deepEqual(lists.interrupted.map(row => row.appointmentId), [12, 13]);
  assert.equal(lists.followUp.length, 8);
  assert.equal(lists.all.at(-1).name, "Client 9");
  assert.ok(matchesName(lists.all.at(-1).name, "9  cli"));
  assert.equal(matchesName(null, "9"), false);
  assert.equal(paths.length, 2 + report.review.length + report.booked.length);
  assert.equal(readCurrentContinuity({ report: { ...report, review: [{ ...report.review[0], appointmentId: -1 }] } }), undefined);
});

test("initial clients appear immediately, rise after three Perth days and leave when rebooked", async context => {
  const { report } = await request(context, [
    session(1, 1, 0, { ...initial, startAt: "00:00", endAt: "00:10" }),
    session(2, 2, -1, { ...initial, startAt: "23:05", endAt: "00:05" }),
    session(3, 3, -2, initial), session(4, 4, -3, initial),
    session(5, 5, -8, initial), session(6, 5, 2, upcoming),
    session(7, 6, -30), session(8, 7, -4, initial), session(9, 7, -1, { attendanceState: "No Show" }),
    session(10, 8, 0, initial),
  ], { time: "09:50" });
  assert.deepEqual(report.review.map(row => [row.appointmentId, readyForFollowUp(row, today)]), [
    [7, true], [4, true], [9, true], [3, false], [2, false], [10, false],
  ]);
});

test("established clients appear at session end and get three-day priority independent of their usual gap", async context => {
  const { report } = await request(context, [
    session(1, 1, -58), session(2, 1, -45), session(3, 1, -32), session(4, 1, -19),
    session(5, 2, -59), session(6, 2, -31), session(7, 2, -3),
    session(8, 3, -2), session(9, 4, 0),
    session(10, 5, -19), session(11, 5, 10, upcoming),
    session(12, 6, -10), session(13, 6, 0, { ...upcoming, endAt: "10:00" }),
  ], { time: "09:50" });
  assert.deepEqual(report.review.map(row => [row.appointmentId, row.usualGap, readyForFollowUp(row, today)]), [
    [4, 13, true], [7, 28, true], [8, null, false], [9, null, false],
  ]);
  assert.equal(report.unbooked, report.review.length);
});

test("marked clients leave all review categories while attendance figures stay intact", async context => {
  const { report } = await request(context, [
    session(1, 1, -4, initial), session(2, 2, -2), session(3, 3, -6, { attendanceState: "Cancelled" }),
    session(4, 4, -9, { attendanceState: "No Show" }), session(5, 5, -5), session(6, 6, -3),
  ], { statuses: { 1: "On Hold", 2: "Closed", 3: " closed ", 4: "ON HOLD", 5: "Active", 6: "Enclosed" } });
  assert.deepEqual(report.review.map(row => row.appointmentId), [5, 6]);
  assert.equal(report.unchecked.length, 0);
  assert.deepEqual([report.active, report.initial, report.unbooked], [4, 1, 4]);
  assert.doesNotMatch(JSON.stringify(report), /Client [1234]|On Hold|Closed|Enclosed/);
  assert.match(report.review[0].statusCheck, /^[a-f0-9]{64}$/);
  assert.equal(readCurrentContinuity({ report: { ...report, review: [{ ...report.review[0], statusCheck: "bad" }] } }), undefined);
});

test("profile reads are bounded and unchecked links stay separate from follow-up", async context => {
  const { report, paths, client } = await request(context, [
    ...Array.from({ length: 49 }, (_, i) => session(i + 1, i + 1, -8, { clients: [{ id: i + 1 }] })),
    session(50, 50, -1, { clients: [{ id: 50 }] }), session(51, 50, 1, upcoming),
  ], { failProfile: 2 });
  assert.equal(report.review.length, 47);
  assert.equal(report.review[0].name, "Client 1");
  assert.equal(report.review.at(-1).name, "Client 48");
  assert.deepEqual(report.unchecked.map(row => row.appointmentId), [2, 49]);
  assert.equal(paths.filter(path => path.includes("profiles")).length, 48);
  assert.ok(!paths.includes("/api/v1/client-profiles/50"));
  assert.deepEqual(report.booked.map(row => row.name), [null]);
  const next = await client.getCurrentContinuity();
  assert.equal(next.report.review.length, 48);
  assert.deepEqual(next.report.unchecked.map(row => row.appointmentId), [2]);
  assert.deepEqual(next.report.booked.map(row => row.name), ["Client 50"]);
  assert.deepEqual(paths.slice(-3), [
    "/api/v1/client-profiles/2", "/api/v1/client-profiles/49", "/api/v1/client-profiles/50",
  ]);
});

test("a slow profile lookup stops later batches and marks the unchecked appointments", async context => {
  const rows = Array.from({ length: 9 }, (_, i) => session(i + 1, i + 1, -3, { clients: [{ id: i + 1 }] }));
  const { report, paths } = await request(context, rows, { slowProfiles: true });
  assert.equal(report.review.length, 4);
  assert.equal(report.unchecked.length, 5);
  assert.equal(paths.filter(path => path.includes("profiles")).length, 4);
  assert.equal(report.unchecked.at(-1).appointmentId, 9);
});

test("a repeat read fills missing booked names even with no pending follow-up checks", async context => {
  const booked = Array.from({ length: 49 }, (_, i) => session(i + 1, i + 1, 1, upcoming));
  const { report, client, paths } = await request(context, booked);
  assert.equal(report.unchecked.length, 0);
  assert.equal(report.booked.at(-1).name, null);
  paths.length = 0;
  const next = await client.getCurrentContinuity();
  assert.equal(next.report.booked.at(-1).name, "Client 49");
  assert.deepEqual(paths.filter(path => path.includes("profiles")), ["/api/v1/client-profiles/49"]);
});

test("a failed diary read cannot label clients as unbooked", async context => {
  await request(context, [session(1, 1, -35)], { failList: -41 });
});

test("an unavailable older lookback leaves diary and interruption reviews usable without guessing usual gaps", async context => {
  const { report } = await request(context, [
    session(1, 1, -35), session(2, 2, -15, initial), session(3, 3, -1, { attendanceState: "No Show" }),
    session(4, 4, 1, upcoming),
  ], { failList: -179 });
  assert.equal(report.historyAvailable, false);
  assert.equal(report.active, 2);
  assert.equal(report.weeks[0].other, 1);
  assert.deepEqual(report.review.map(row => row.reason), ["unbooked", "initial", "missed"]);
});
