import { getTimeZoneInfo, getZonedDateTime, perthTimeZone, perthUtcOffsetMinutes } from "../zonedTime.ts";
import { businessHours, type ClockTime } from "./contact.ts";

type AustralianTimeZoneRegion = Readonly<{
  label: string;
  timeZone: string;
}>;

type ActiveTimeZoneGroup = {
  abbreviation: string;
  offsetMinutes: number;
  regionLabels: string[];
  representativeTimeZone: string;
};

export type TimeZoneOption = Readonly<{
  value: string;
  label: string;
}>;

export type BusinessHoursInTimeZone = Readonly<{
  abbreviation: string;
  hours: string;
}>;

const australianTimeZoneRegions: readonly AustralianTimeZoneRegion[] = [
  { label: "WA", timeZone: perthTimeZone },
  { label: "SA", timeZone: "Australia/Adelaide" },
  { label: "NT", timeZone: "Australia/Darwin" },
  { label: "QLD", timeZone: "Australia/Brisbane" },
  { label: "NSW / ACT / VIC / TAS", timeZone: "Australia/Sydney" },
];

// Mid-summer and mid-winter between them observe every standard and daylight-saving zone.
const seasonalReferenceDates = [
  new Date("2026-01-15T00:00:00.000Z"),
  new Date("2026-07-15T00:00:00.000Z"),
];

function getActiveTimeZoneGroups(date: Date): ActiveTimeZoneGroup[] {
  const groupsByAbbreviation = new Map<string, ActiveTimeZoneGroup>();

  for (const region of australianTimeZoneRegions) {
    const { abbreviation, offsetMinutes } = getTimeZoneInfo(date, region.timeZone);
    const existingGroup = groupsByAbbreviation.get(abbreviation);

    if (existingGroup) {
      existingGroup.regionLabels.push(region.label);
    } else {
      groupsByAbbreviation.set(abbreviation, {
        abbreviation,
        offsetMinutes,
        regionLabels: [region.label],
        representativeTimeZone: region.timeZone,
      });
    }
  }

  return [...groupsByAbbreviation.values()].sort(
    (first, second) => first.offsetMinutes - second.offsetMinutes,
  );
}

function formatTimeZoneLabel(abbreviation: string, regionLabels: readonly string[]) {
  return `${abbreviation} (${regionLabels.join(" / ")})`;
}

function formatClockTime({ hour, minute }: ClockTime) {
  const dayPeriod = hour < 12 ? "am" : "pm";

  return `${hour % 12 || 12}.${String(minute).padStart(2, "0")}${dayPeriod}`;
}

export function formatClockTimeRange(start: ClockTime, end: ClockTime) {
  return `${formatClockTime(start)} to ${formatClockTime(end)}`;
}

export function getActiveAustralianTimeZoneOptions(date = new Date()): TimeZoneOption[] {
  return getActiveTimeZoneGroups(date).map((group) => ({
    value: group.abbreviation,
    label: formatTimeZoneLabel(group.abbreviation, group.regionLabels),
  }));
}

export function getAustralianTimeZoneLabel(value: string, date = new Date()) {
  const activeGroup = getActiveTimeZoneGroups(date).find((group) => group.abbreviation === value);

  if (activeGroup) {
    return formatTimeZoneLabel(activeGroup.abbreviation, activeGroup.regionLabels);
  }

  // A zone that was active when the visitor loaded the form may have ended by submission.
  const seasonalRegionLabels = australianTimeZoneRegions
    .filter((region) => seasonalReferenceDates.some((referenceDate) => (
      getTimeZoneInfo(referenceDate, region.timeZone).abbreviation === value
    )))
    .map((region) => region.label);

  return seasonalRegionLabels.length > 0
    ? formatTimeZoneLabel(value, seasonalRegionLabels)
    : "";
}

export function getBusinessHoursByTimeZone(date = new Date()): BusinessHoursInTimeZone[] {
  const perthDate = getZonedDateTime(date, perthTimeZone);

  const toUtc = ({ hour, minute }: ClockTime) => new Date(Date.UTC(
    perthDate.year,
    perthDate.month - 1,
    perthDate.day,
    hour,
    minute - perthUtcOffsetMinutes,
  ));

  const opens = toUtc(businessHours.opens);
  const closes = toUtc(businessHours.closes);

  return getActiveTimeZoneGroups(opens).map((group) => ({
    abbreviation: group.abbreviation,
    hours: formatClockTimeRange(
      getZonedDateTime(opens, group.representativeTimeZone),
      getZonedDateTime(closes, group.representativeTimeZone),
    ),
  }));
}
