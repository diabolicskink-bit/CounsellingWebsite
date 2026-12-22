import assert from "node:assert/strict";
import { test } from "node:test";
import { agendaDay, dayEntries, daySummary, overviewSchedule } from "../../../src/dashboard/overview/overviewSchedule.ts";
import { unansweredFailures } from "../../../src/dashboard/overview/websiteTrend.ts";
import { websiteLink, websiteRange } from "../../../src/dashboard/analytics/reports/websitePeriod.ts";
import { privateRoutePaths as paths } from "../../../src/app/routes.ts";

const now = Date.parse("2027-01-01T10:00:00+08:00");
const session = {
  date: "2027-01-01", startAt: "10:00", endAt: "10:50", attendanceState: "Confirmed",
};

test("Overview moves from a current slot to the next open booking at the scheduled end", () => {
  const appointments = [
    { ...session, id: 1, startAt: "09:00", endAt: "10:00", attendanceState: "Completed" },
    { ...session, id: 2 },
    { ...session, id: 3, startAt: "11:00", endAt: "11:50", attendanceState: "No Show" },
    { ...session, id: 4, startAt: "12:00", endAt: "12:50" },
  ];
  const { focus } = overviewSchedule(appointments, now);
  assert.equal(focus.id, 2);
  assert.equal(focus.current, true);
  const later = overviewSchedule(appointments, focus.finish);
  assert.equal(later.focus.id, 4);
  assert.equal(later.focus.current, false);
  assert.equal(overviewSchedule([{ ...session, attendanceState: "Cancelled" }], now).focus, undefined);
});

test("Overview marks ended bookings without an outcome and shows only longer free stretches", () => {
  const { slots, following } = overviewSchedule([
    { ...session, id: 1, startAt: "08:00", endAt: "08:50", attendanceState: "Confirmed" },
    { ...session, id: 2, startAt: "09:00", endAt: "09:50", attendanceState: "No Show" },
    { ...session, id: 3, startAt: "10:00", endAt: "10:50" },
    { ...session, id: 4, startAt: "11:30", endAt: "12:20" },
  ], now);
  assert.deepEqual(slots.map(slot => slot.unrecorded), [true, false, false, false]);
  assert.equal(following.id, 4);
  const breaks = dayEntries(slots).filter(entry => entry.kind === "free");
  assert.deepEqual(breaks.map(entry => entry.minutes), [40]);
});

test("only the agenda counts personal time and an overlap cannot appear as free time or count twice", () => {
  const { slots } = overviewSchedule([
    { ...session, id: 1 },
    { ...session, id: 2, startAt: "12:00", endAt: "12:50" },
  ], now);
  const block = { start: now + 40 * 60_000, finish: now + 95 * 60_000, title: "Dentist" };
  const day = agendaDay(session.date, slots, [block]);
  assert.deepEqual(dayEntries(day.bookings).map(entry => entry.kind), ["session", "personal", "session"]);
  assert.equal(day.minutes, 145);
  assert.equal(daySummary(slots, session.date).minutes, 100);
  assert.deepEqual(dayEntries(slots, false).map(entry => entry.kind), ["session", "session"]);
});

test("overnight personal time is shown on each affected Perth day, ending at midnight exclusively", () => {
  const block = { start: Date.parse("2026-12-31T15:00Z"), finish: Date.parse("2027-01-01T16:00Z"), title: null };
  assert.equal(agendaDay("2026-12-31", [], [block]).minutes, 60);
  assert.equal(agendaDay("2027-01-01", [], [block]).minutes, 1440);
  assert.equal(agendaDay("2027-01-02", [], [block]).bookings.length, 0);
});

test("schedule clips overnight sessions, flags nested overlaps and keeps adjacent appointments distinct", () => {
  const { slots } = overviewSchedule([
    { ...session, id: 1, date: "2026-12-31", startAt: "23:30", endAt: "01:00" },
    { ...session, id: 2, startAt: "00:10", endAt: "00:20" },
    { ...session, id: 3, startAt: "00:30", endAt: "00:40" },
    { ...session, id: 4, startAt: "01:00", endAt: "02:00" },
  ], now);
  assert.equal(agendaDay("2026-12-31", slots, []).minutes, 30);
  const day = agendaDay(session.date, slots, []);
  assert.equal(day.minutes, 120);
  assert.deepEqual([...day.overlaps].map(slot => slot.id), [1, 2, 3]);
  assert.equal(day.bookings[0].start, Date.parse("2027-01-01T00:00:00+08:00"));
});

test("website tabs carry valid Perth dates and the bot choice without copying private drilldown IDs", () => {
  const today = "2027-01-11";
  const params = new URLSearchParams({ month: "2027-01", bots: "include", expanded: "private", visitor: "private" });
  const pages = new URL(websiteLink(paths.analyticsPageViews, params, today), "https://example.test");
  assert.deepEqual(Object.fromEntries(pages.searchParams), { start: "2027-01-01", end: today, bots: "include" });
  assert.equal(websiteLink(paths.analyticsExcluded, params, today), paths.analyticsExcluded);
  const range = new URLSearchParams({ start: "2026-12-19", end: "2027-01-05" });
  assert.equal(websiteLink(paths.analytics, range, today), `${paths.analytics}?date=2027-01-05`);
  assert.equal(websiteLink(paths.analyticsEnquiries, range, today), `${paths.analyticsEnquiries}?month=2027-01`);
  assert.equal(websiteRange("2026-01-10", today, today), null);
  assert.equal(websiteRange(today, "2027-01-12", today), null);
});

test("a failed form send stays on the to-do list until the same browser sends an enquiry", () => {
  const event = (eventId, eventType, occurredAt, visitorId = "visitor-1") => ({ eventId, eventType, occurredAt, visitorId });
  const failed = event("failed", "enquiry_failed", "2026-12-30T01:00:00Z");
  const earlier = event("earlier", "enquiry_sent", "2026-12-29T01:05:00Z");
  const other = event("other", "enquiry_sent", "2026-12-30T01:05:00Z", "visitor-2");
  const followUp = event("phone", "phone_link_clicked", "2026-12-30T01:05:00Z");
  assert.deepEqual(unansweredFailures([other, failed, earlier], now), [failed]);
  assert.deepEqual(unansweredFailures([followUp, failed], now), []);
  assert.deepEqual(unansweredFailures([failed], Date.parse("2027-01-14T10:00:00+08:00")), []);
});
