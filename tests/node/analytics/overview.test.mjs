import assert from "node:assert/strict";
import { test } from "node:test";
import { overviewSchedule } from "../../../src/pages/analytics/overviewSchedule.ts";

const now = Date.parse("2027-01-01T10:00:00+08:00");
const session = {
  date: "2027-01-01", startAt: "10:00", endAt: "10:50", attendanceState: "Confirmed", reminder: true,
};

test("Overview moves from a current slot to the next open booking at the scheduled end", () => {
  const appointments = [
    { ...session, id: 1, startAt: "09:00", endAt: "10:00", attendanceState: "Completed" },
    { ...session, id: 2 },
    { ...session, id: 3, startAt: "11:00", endAt: "11:50", attendanceState: "No Show" },
    { ...session, id: 4, startAt: "12:00", endAt: "12:50" },
  ];
  const { focus, checks } = overviewSchedule(appointments, now);
  assert.equal(focus.id, 2);
  assert.equal(focus.current, true);
  assert.deepEqual(checks, []);
  const later = overviewSchedule(appointments, focus.finish);
  assert.equal(later.focus.id, 4);
  assert.equal(later.focus.current, false);
  assert.deepEqual(later.checks.map(s => s.id), [2]);
  assert.equal(overviewSchedule([], now).focus, undefined);
});

test("only upcoming checks within 48 hours qualify and missing reminder data stays unknown", () => {
  const appointments = [
    { ...session, id: 1, date: "2027-01-02", attendanceState: "Pending", reminder: false },
    { ...session, id: 2, date: "2027-01-02", reminder: null },
    { ...session, id: 3, date: "2027-01-03", reminder: false },
    { ...session, id: 4, date: "2027-01-03", startAt: "10:01", attendanceState: "Pending" },
  ];
  assert.deepEqual(overviewSchedule(appointments, now).checks.map(s => s.id), [1, 3]);
});
