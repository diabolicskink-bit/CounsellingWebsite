import assert from "node:assert/strict";
import { test } from "node:test";
import { clientAccount } from "../../../src/dashboard/practice/client/clientAccount.ts";
import { courseSummary } from "../../../src/dashboard/practice/client/clientCourse.ts";

const now = Date.parse("2027-01-05T14:30:00+08:00");
const session = (id, date, attendanceState, extra = {}) => ({
  id, date, startAt: "10:00", endAt: "10:50", attendanceState, flag: null, location: null, reason: null, ...extra,
});
const sessions = [
  session(1, "2026-11-01", "Completed"),
  session(2, "2026-11-15", "Completed"),
  session(3, "2026-11-22", "No Show"),
  session(4, "2026-11-29", "Completed"),
  session(5, "2026-12-27", "Completed"),
  session(6, "2027-01-03", "Late Cancellation", { reason: "Illness" }),
  session(7, "2027-01-04", "Pending"),
  session(8, "2027-01-10", "Pending"),
  session(9, "2027-01-17", "Rescheduled"),
  session(10, "2027-01-24", "Pending"),
];
const anchor = sessions[7];

test("the course counts outcomes, numbers this booking and finds the next one still on", () => {
  const course = courseSummary(sessions, anchor, now);
  assert.deepEqual(course.counts, { completed: 4, noShow: 1, late: 1, withdrawn: 1, unrecorded: 1, upcoming: 2, other: 0 });
  assert.equal(course.attendance, 4 / 6);
  // Gaps of 14, 14 and 28 days between completed sessions.
  assert.equal(course.usualGap, 14);
  assert.equal(course.first.id, 1);
  assert.equal(course.number, 5);
  assert.equal(course.next.id, 10);

  const missed = courseSummary(sessions, sessions[2], now);
  assert.equal(missed.number, null);
  assert.equal(missed.next.id, 8);
  assert.equal(courseSummary(sessions, sessions[9], now).number, null);
  const during = Date.parse("2027-01-10T10:20:00+08:00");
  assert.equal(courseSummary(sessions, sessions[2], during).next.id, 8);
});

test("the previous session is the last completed session before the selected booking", () => {
  assert.equal(courseSummary(sessions, anchor, now).previous.id, 5);
  assert.equal(courseSummary(sessions, sessions[2], now).previous.id, 2);
  assert.equal(courseSummary(sessions, sessions[0], now).previous, null);
});

test("short consults stay on the diary but do not count as held sessions or affect attendance and gaps", () => {
  const consult = session(23, "2026-10-28", "Completed", { endAt: "10:15" });
  const repeat = session(24, "2026-11-15", "Completed", { startAt: "14:00", endAt: "14:50" });
  const nextCall = session(25, "2027-01-12", "Pending", { endAt: "10:15" });
  const course = courseSummary([consult, sessions[0], sessions[1], repeat, anchor, nextCall], anchor, now);
  assert.equal(course.counts.completed, 3);
  assert.equal(course.number, 4);
  assert.equal(course.usualGap, null); // Only two distinct days attended.
  assert.equal(course.next.id, nextCall.id);
  assert.equal(courseSummary([consult], consult, now).number, null);
});

test("client billing counts invoices when the session ends, even if invoiced or due earlier", () => {
  const booking = session(12, "2027-01-05", "Pending", { startAt: "23:45", endAt: "00:30" });
  const finish = Date.parse("2027-01-06T00:30:00+08:00");
  const earlier = { appointmentId: 5, balance: 4000, date: "2026-12-31", due: "2027-01-20" };
  const current = { appointmentId: 12, balance: 5000, due: "2027-01-05" };
  const future = { appointmentId: anchor.id, balance: 6000, due: "2027-01-01" };
  const file = { sessions, unpaid: [earlier, current, future] };

  const during = clientAccount(booking, file, finish - 1);
  assert.equal(during.bookingPast, false);
  const previous = { ...earlier, date: "2026-12-27" };
  assert.deepEqual(during.unpaid, [previous]);
  assert.equal(during.total, 4000);
  assert.equal(during.overdue, 0);

  const after = clientAccount(booking, file, finish);
  assert.equal(after.bookingPast, true);
  assert.deepEqual(after.unpaid, [previous, { ...current, date: booking.date }]);
  assert.equal(after.total, 9000);
  assert.equal(after.overdue, 1);
});

test("unlinked invoices use the Perth issue date and unverifiable balances stay unavailable", () => {
  const yesterday = { appointmentId: null, date: "2027-01-04", balance: 4000, due: null };
  const today = { ...yesterday, date: "2027-01-05" };
  const midnight = Date.parse("2027-01-05T00:00:00+08:00");
  const account = unpaid => clientAccount(anchor, { sessions: null, unpaid }, midnight);
  assert.deepEqual(account([yesterday, today]).unpaid, [yesterday]);
  assert.equal(account([{ ...yesterday, appointmentId: 5 }]).unpaid, null);
  assert.equal(account(null).unpaid, null);
});
