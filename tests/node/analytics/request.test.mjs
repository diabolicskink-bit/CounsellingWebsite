import assert from "node:assert/strict";
import { test } from "node:test";
import { getAnalyticsSelection } from "../../../src/server/reporting/request.ts";

const now = new Date("2026-08-15T16:00:00Z"); // Midnight on 16 August in Perth.
const visitorId = "7a2f0000-0000-4000-8000-000000000004";
const range = { start: "2025-08-16", end: "2026-08-16" }; // 366 days inclusive.

test("report selections use Perth dates, canonical visitor IDs and explicit bot inclusion", () => {
  const dates = { startDate: range.start, endDate: range.end };
  for (const [query, selection] of [
    [undefined, { type: "daily", date: "2026-08-16" }],
    [{ report: "overview" }, { type: "overview", endDate: "2026-08-16" }],
    [{ visitor: visitorId.toUpperCase() }, { type: "visitor", visitorId }],
    [{ month: "2026-08" }, { type: "monthly", month: "2026-08", includeBots: false }],
    [{ month: "2026-08", bots: "include" }, { type: "monthly", month: "2026-08", includeBots: true }],
    [range, { ...dates, type: "pageViews", includeBots: false }],
    [{ ...range, report: "keywords" }, { ...dates, type: "keywords", includeBots: false }],
    [{ ...range, report: "referrers", bots: "include" }, { ...dates, type: "referrers", includeBots: true }],
  ]) {
    assert.deepEqual(getAnalyticsSelection(query, now), { type: "valid", selection }, JSON.stringify(query));
  }
});

test("rejects malformed, mixed and out-of-bounds selections", () => {
  for (const query of [
    { limit: "100" },
    { date: ["2026-08-14"] },
    { date: "2026-02-31" },
    { month: "2026-13" },
    { visitor: "not-a-visitor" },
    { report: "overview", bots: "include" },
    { report: "keywords" },
    { ...range, report: "unknown" },
    { ...range, bots: "exclude" },
    { ...range, visitor: visitorId },
    { start: "2026-08-01" },
    { ...range, start: "2026-08-17" },
    { start: "2026-08-17", end: "2026-08-17" },
    { ...range, start: "2025-08-15" },
  ]) {
    assert.equal(getAnalyticsSelection(query, now).type, "invalid", JSON.stringify(query));
  }
});

test("practice allows up to 92 complete Perth days and always excludes bots", () => {
  const midnight = new Date("2026-09-30T16:00:00Z");
  const query = { report: "practice", start: "2026-07-01", end: "2026-09-30" };
  assert.equal(getAnalyticsSelection(query, midnight).selection.period.days, 92);

  for (const patch of [
    { start: "2026-06-30" },
    { start: "2026-09-30", end: "2026-10-01" },
    { bots: "include" },
  ]) {
    assert.equal(getAnalyticsSelection({ ...query, ...patch }, midnight).type, "invalid", JSON.stringify(patch));
  }
});
