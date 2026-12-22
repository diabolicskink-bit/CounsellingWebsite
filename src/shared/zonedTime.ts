export const perthTimeZone = "Australia/Perth";
export const perthUtcOffsetMinutes = 8 * 60;

type ZonedDateTime = Readonly<{
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}>;

// Abbreviations come from the UTC offset rather than Intl's localised zone names, which vary
// between runtimes and would otherwise leak into the value the enquiry form submits.
const abbreviationsByOffsetMinutes = new Map<number, string>([
  [480, "AWST"],
  [570, "ACST"],
  [600, "AEST"],
  [630, "ACDT"],
  [660, "AEDT"],
]);

const dateTimeFormatters = new Map<string, Intl.DateTimeFormat>();

function getDateTimeFormatter(timeZone: string) {
  let formatter = dateTimeFormatters.get(timeZone);

  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-AU", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      // Offset arithmetic requires midnight to be 00:00 on the displayed date.
      hourCycle: "h23",
    });
    dateTimeFormatters.set(timeZone, formatter);
  }

  return formatter;
}

export function getZonedDateTime(date: Date, timeZone: string): ZonedDateTime {
  const parts = getDateTimeFormatter(timeZone).formatToParts(date);

  const getNumber = (type: Intl.DateTimeFormatPartTypes) => {
    const part = parts.find((candidate) => candidate.type === type);

    if (!part) {
      throw new Error(`Missing ${type} in formatted ${timeZone} date/time.`);
    }

    return Number(part.value);
  };

  return {
    year: getNumber("year"),
    month: getNumber("month"),
    day: getNumber("day"),
    hour: getNumber("hour"),
    minute: getNumber("minute"),
    second: getNumber("second"),
  };
}

function getUtcOffsetMinutes(date: Date, timeZone: string) {
  const { year, month, day, hour, minute, second } = getZonedDateTime(date, timeZone);
  const zonedTime = Date.UTC(year, month - 1, day, hour, minute, second);

  return Math.round((zonedTime - date.getTime()) / 60000);
}

/** Lord Howe has its own names even when its offset matches a mainland zone. */
export function getTimeZoneInfo(date: Date, timeZone: string) {
  const offsetMinutes = getUtcOffsetMinutes(date, timeZone);
  const zone = getDateTimeFormatter(timeZone).resolvedOptions().timeZone;
  if (zone.startsWith("Australia/") && zone !== "Australia/Lord_Howe") {
    const abbreviation = abbreviationsByOffsetMinutes.get(offsetMinutes);
    if (abbreviation) return { abbreviation, offsetMinutes };
  }

  const formatter = new Intl.DateTimeFormat("en-AU", { timeZone, timeZoneName: "short" });
  const abbreviation = formatter.formatToParts(date).find(part => part.type === "timeZoneName")?.value ?? timeZone;
  return { abbreviation, offsetMinutes };
}
