const dateKeyPattern = /^\d{4}-\d{2}-\d{2}$/;
const monthKeyPattern = /^\d{4}-\d{2}$/;

const perthDateFormatter = new Intl.DateTimeFormat("en-CA", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Australia/Perth",
  year: "numeric",
});

export function getPerthDateKey(date = new Date()) {
  const parts = perthDateFormatter.formatToParts(date);
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
}

export function getPerthMonthKey(date = new Date()) {
  return getPerthDateKey(date).slice(0, 7);
}

/** Shift a calendar date without letting the host time zone affect the result. */
export function shiftDateKey(dateKey: string, offset: number) {
  const shifted = new Date(dateKey);
  shifted.setUTCDate(shifted.getUTCDate() + offset);
  return shifted.toISOString().slice(0, 10);
}

/** Whole calendar days from one date key to another, negative when `end` comes first. */
export function daysBetween(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / 86_400_000;
}

export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !dateKeyPattern.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const parsedDate = new Date(Date.UTC(year, month - 1, day, 12));

  return !Number.isNaN(parsedDate.valueOf())
    && parsedDate.toISOString().slice(0, 10) === value;
}

export function isMonthKey(value: unknown): value is string {
  if (typeof value !== "string" || !monthKeyPattern.test(value)) {
    return false;
  }

  const month = Number(value.slice(5));

  return month >= 1 && month <= 12;
}

/** Western Australia has no daylight saving, so a Perth local date-time converts with a fixed offset. */
export function perthTimestamp(localDateTime: string) {
  return Date.parse(`${localDateTime}+08:00`);
}
