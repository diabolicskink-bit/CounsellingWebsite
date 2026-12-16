import assert from "node:assert/strict";
import { test } from "node:test";
import { overviewSchedule } from "../../../src/pages/analytics/overviewSchedule.ts";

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
