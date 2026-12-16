import assert from "node:assert/strict";
import { test } from "node:test";
import { catchUp, courseSummary } from "../../../src/dashboard/client/clientCourse.ts";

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
});

test("catching up lists what happened since the last completed session, other than its own note", () => {
  const notes = [
    { id: 30, type: "Admin", status: "Completed", date: "2026-12-30", appointmentId: null },
    { id: 31, type: "Clinical", status: "Completed", date: "2026-12-27", appointmentId: 5 },
    { id: 32, type: "Clinical", status: "Completed", date: "2026-11-29", appointmentId: 4 },
  ];
  const { last, missed, notes: since } = catchUp(sessions, notes, anchor, now);
  assert.equal(last.id, 5);
  assert.deepEqual(missed.map(({ id }) => id), [6, 7]);
  assert.deepEqual(since.map(({ id }) => id), [30]);

  const first = catchUp([anchor], null, anchor, now);
  assert.deepEqual(first, { last: null, missed: [], notes: [] });
});
