import { getPerthDateKey, isDateKey, shiftDateKey } from "../dates.ts";
import { reviewDaysAhead } from "./session.ts";
import { isCount, isNullableId, isNullableString, isRecord, isZandaId } from "./validation.ts";

/** Days after the last completed visit before an unbooked client gains follow-up priority. */
export const followUpDays = 3;
/** The forward diary divides the 42 days from today into weeks. */
export const diaryWeeks = reviewDaysAhead / 7;
/** The latest instant a JavaScript Date can represent. */
const maxTimestamp = 8.64e15;
export const followUpStatuses = ["On Hold", "Closed"] as const;
export type FollowUpStatus = typeof followUpStatuses[number];
export type StatusChange = { appointmentId: number; statusCheck: string; status: FollowUpStatus };

/** Zanda status names match regardless of case and surrounding spaces. */
export function matchesStatusName(name: string | null, status: FollowUpStatus) {
  return name?.trim().toLowerCase() === status.toLowerCase();
}

/** These clients leave the follow-up lists. Attendance, billing and historical figures still include them. */
export function excludedFromFollowUp(status: string | null) {
  return followUpStatuses.some(label => matchesStatusName(status, label));
}

function isStatusCheck(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

export function isStatusChange(value: unknown): value is StatusChange {
  return isRecord(value) && Object.keys(value).length === 3 && isZandaId(value.appointmentId)
    && isStatusCheck(value.statusCheck) && followUpStatuses.some(status => value.status === status);
}

export type DiaryWeek = {
  start: string;
  end: string;
  initial: number;
  other: number;
  clients: number;
};

export type ContinuityReview = {
  reason: "initial" | "unbooked" | "cancelled" | "missed";
  awaitingSecond: boolean;
  name: string | null;
  appointmentId: number | null;
  /** Opaque check of the booking, client and profile shown at confirmation. */
  statusCheck: string | null;
  /** The last ended booking, which may have been missed or cancelled. */
  date: string;
  lastCompleted: string | null;
  daysSince: number;
  usualGap: number | null;
};

/** A missed or cancelled booking does not reset the clock since the last completed visit. */
export function readyForFollowUp(row: ContinuityReview, today: string) {
  return (row.lastCompleted ?? row.date) <= shiftDateKey(today, -followUpDays);
}

/** Both windows include today. Booking coverage counts active profiles only. */
export type CurrentContinuity = {
  asOf: number;
  today: string;
  since: string;
  until: string;
  /** Older attendance supplies the usual gap only. */
  historyAvailable: boolean;
  active: number;
  initial: number;
  initialOnly: number;
  /** Among initial clients yet to return, those with a booking in the diary. */
  initialBooked: number;
  unbooked: number;
  oneBooking: number;
  multipleBookings: number;
  weeks: DiaryWeek[];
  review: ContinuityReview[];
  unchecked: { appointmentId: number | null; date: string }[];
  unlinked: number;
  unresolved: number;
};

export type CurrentContinuityResponse = { report: CurrentContinuity };

function isWeek(value: unknown, start: string): value is DiaryWeek {
  return isRecord(value) && value.start === start && value.end === shiftDateKey(start, 6)
    && isCount(value.initial) && isCount(value.other) && isCount(value.clients)
    && value.clients <= value.initial + value.other && (value.clients > 0 || value.initial + value.other === 0);
}

function isReview(value: unknown, today: string, since: string, historyAvailable: boolean): value is ContinuityReview {
  if (!isRecord(value) || !isNullableString(value.name)
    || !isNullableId(value.appointmentId)
    || !(value.statusCheck === null || (value.name && value.appointmentId && isStatusCheck(value.statusCheck)))
    || !isDateKey(value.date) || value.date < since || value.date > today
    || !isCount(value.daysSince) || value.daysSince >= reviewDaysAhead || value.date !== shiftDateKey(today, -value.daysSince)
    || !(value.usualGap === null || isCount(value.usualGap))) return false;
  if (typeof value.awaitingSecond !== "boolean" || (value.awaitingSecond && !isDateKey(value.lastCompleted))) return false;
  if (!historyAvailable && value.usualGap !== null) return false;
  if (value.reason === "initial" || value.reason === "unbooked") {
    return value.lastCompleted === value.date && value.awaitingSecond === (value.reason === "initial");
  }
  return (value.reason === "cancelled" || value.reason === "missed")
    && (value.lastCompleted === null || (isDateKey(value.lastCompleted) && value.lastCompleted <= value.date));
}

function isCurrentContinuity(value: unknown): value is CurrentContinuity {
  if (!isRecord(value)) return false;
  const { today, since, until, historyAvailable, active, initial, initialOnly, initialBooked, unbooked, oneBooking, multipleBookings } = value;
  return isDateKey(today) && isCount(value.asOf) && value.asOf <= maxTimestamp && getPerthDateKey(new Date(value.asOf)) === today
    && since === shiftDateKey(today, 1 - reviewDaysAhead)
    && until === shiftDateKey(today, reviewDaysAhead - 1)
    && isCount(active) && isCount(initial) && isCount(initialOnly) && isCount(initialBooked)
    && isCount(unbooked) && isCount(oneBooking) && isCount(multipleBookings)
    && active === unbooked + oneBooking + multipleBookings
    && initial <= active && initialOnly <= initial && initialBooked <= initialOnly
    && initialOnly - initialBooked <= unbooked && initialBooked <= oneBooking + multipleBookings
    && typeof historyAvailable === "boolean" && isCount(value.unlinked) && isCount(value.unresolved)
    && Array.isArray(value.weeks) && value.weeks.length === diaryWeeks
    && value.weeks.every((week, i) => isWeek(week, shiftDateKey(today, i * 7)))
    && Array.isArray(value.unchecked) && value.unchecked.every(row => isRecord(row)
      && isNullableId(row.appointmentId) && isDateKey(row.date) && row.date >= since && row.date <= today)
    && Array.isArray(value.review) && value.review.every(row => isReview(row, today, since, historyAvailable));
}

export function readCurrentContinuity(body: unknown): CurrentContinuity | undefined {
  return isRecord(body) && isCurrentContinuity(body.report) ? body.report : undefined;
}
