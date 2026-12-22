import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getActiveAustralianTimeZoneOptions,
  getAustralianTimeZoneLabel,
  getBusinessHoursByTimeZone,
} from "../../../src/shared/enquiry/timeZones.ts";

const summer = new Date("2026-01-15T00:00:00Z");
const winter = new Date("2026-07-15T00:00:00Z");

test("the form groups regions by the time they currently observe", () => {
  const options = date => getActiveAustralianTimeZoneOptions(date).map(({ value }) => value);
  assert.deepEqual(options(summer), ["AWST", "ACST", "AEST", "ACDT", "AEDT"]);
  assert.deepEqual(options(winter), ["AWST", "ACST", "AEST"]);
  assert.match(getAustralianTimeZoneLabel("AEST", winter), /NSW/);
  assert.doesNotMatch(getAustralianTimeZoneLabel("AEST", summer), /NSW/);
});

test("a daylight-saving option remains valid if the clocks changed after opening the form", () => {
  assert.match(getAustralianTimeZoneLabel("AEDT", winter), /NSW/);
});

test("Perth business hours account for half-hour offsets and daylight saving", () => {
  const hours = new Map(getBusinessHoursByTimeZone(summer).map(zone => [zone.abbreviation, zone.hours]));
  assert.equal(hours.get("ACST"), "11.00am to 6.30pm");
  assert.equal(hours.get("AEDT"), "12.30pm to 8.00pm");
});

test("business hours switch daylight-saving zones on the Perth calendar date", () => {
  const hasDaylightSaving = timestamp =>
    getBusinessHoursByTimeZone(new Date(timestamp)).some(zone => zone.abbreviation === "AEDT");

  assert.equal(hasDaylightSaving("2026-04-04T15:59:59Z"), true);
  assert.equal(hasDaylightSaving("2026-04-04T16:00:00Z"), false);
  assert.equal(hasDaylightSaving("2026-10-03T15:59:59Z"), false);
  assert.equal(hasDaylightSaving("2026-10-03T16:00:00Z"), true);
});
