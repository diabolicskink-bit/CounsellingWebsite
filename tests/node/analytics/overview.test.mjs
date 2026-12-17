import assert from "node:assert/strict";
import { test } from "node:test";
import { agendaDay, dayEntries, daySummary, overviewSchedule } from "../../../src/dashboard/overview/overviewSchedule.ts";
import { unansweredFailures } from "../../../src/dashboard/overview/websiteTrend.ts";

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
  assert.equal(overviewSchedule([], now).focus, undefined);
});

test("Overview marks ended bookings without an outcome and shows only longer free stretches", () => {
  const { slots, following } = overviewSchedule([
    { ...session, id: 1, startAt: "08:00", endAt: "08:50", attendanceState: "Confirmed" },
    { ...session, id: 2, startAt: "09:00", endAt: "09:50", attendanceState: "No Show" },
    { ...session, id: 3, startAt: "10:00", endAt: "10:50" },
    { ...session, id: 4, startAt: "11:30", endAt: "12:20" },
  ], now);
  assert.deepEqual(slots.map(slot => slot.unrecorded), [true, false, false, false]);
  // Booking confirmation isn't used: an open booking shows no status until it ends without an outcome.
  assert.deepEqual(slots.map(slot => slot.label), ["No outcome", "No Show", null, null]);
  assert.equal(following.id, 4);
  assert.deepEqual(dayEntries(slots).map(entry => entry.kind === "free" ? entry.minutes : entry.slot.id), [1, 2, 3, 40, 4]);
});

test("only the agenda counts personal time and an overlap cannot appear as free time or count twice", () => {
  const { slots, focus } = overviewSchedule([
    { ...session, id: 1 },
    { ...session, id: 2, startAt: "12:00", endAt: "12:50" },
  ], now);
  const block = { start: now + 40 * 60_000, finish: now + 95 * 60_000, title: "Dentist" };
  const day = agendaDay(session.date, slots, [block]);
  assert.deepEqual(dayEntries(day.bookings).map(entry => entry.kind), ["session", "personal", "session"]);
  assert.equal(day.minutes, 145);
  assert.equal(daySummary(slots, session.date).minutes, 100);
  assert.equal(focus.id, 1);
  assert.deepEqual(dayEntries(slots, false).map(entry => entry.kind), ["session", "session"]);
});

test("overnight personal time is shown on each affected Perth day, ending at midnight exclusively", () => {
  const block = { start: Date.parse("2026-12-31T15:00Z"), finish: Date.parse("2027-01-01T16:00Z"), title: null };
  assert.equal(agendaDay("2026-12-31", [], [block]).minutes, 60);
  assert.equal(agendaDay("2027-01-01", [], [block]).minutes, 1440);
  assert.equal(agendaDay("2027-01-02", [], [block]).bookings.length, 0);
});

test("a failed form send stays on the to-do list until the same browser sends an enquiry", () => {
  const event = (eventId, eventType, occurredAt, visitorId = "visitor-1") => ({ eventId, eventType, occurredAt, visitorId });
  const failed = event("failed", "enquiry_failed", "2026-12-30T01:00:00Z");
  const today = Date.parse("2027-01-01T10:00:00+08:00");
  assert.deepEqual(unansweredFailures([failed], today), [failed]);
  assert.deepEqual(unansweredFailures([event("sent", "phone_link_clicked", "2026-12-30T01:05:00Z"), failed], today), []);
  assert.deepEqual(unansweredFailures([event("other", "enquiry_sent", "2026-12-30T01:05:00Z", "visitor-2"), failed], today), [failed]);
  assert.deepEqual(unansweredFailures([failed, event("earlier", "enquiry_sent", "2026-12-29T01:05:00Z")], today), [failed]);
  assert.deepEqual(unansweredFailures([failed], Date.parse("2027-01-14T10:00:00+08:00")), []);
});
