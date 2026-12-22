import { isDateKey, shiftDateKey } from "../dates.ts";
import { reviewDaysAhead, reviewDaysBack } from "./session.ts";
import {
  isAppointmentTime, isCount, isNullableDate, isNullableId, isNullableString, isRecord, isZandaId,
} from "./validation.ts";
import { isAppointmentInvoice, type AppointmentInvoice } from "./billing.ts";

export type AppointmentRequest = { appointmentId: number };
export type AppointmentResponse = { appointment: AppointmentDetail };
export type UpcomingResponse = { appointments: UpcomingAppointment[] };
export type PersonalResponse = { personal: PersonalAppointment[] };
export type ReviewResponse = { review: PracticeReview };

/** Read one week at a time, within the session review and forward diary windows. */
export function scheduleBounds(today: string) {
  return { first: shiftDateKey(today, -reviewDaysBack), last: shiftDateKey(today, reviewDaysAhead - 7) };
}

export function scheduleWeek(start: unknown, today: string) {
  const { first, last } = scheduleBounds(today);
  return isDateKey(start) && start >= first && start <= last
    ? { since: start, until: shiftDateKey(start, 6) } : null;
}

/** Personal blocks may span several days. Both endpoints are epoch milliseconds. */
export type PersonalAppointment = { start: number; finish: number; title: string | null };

/** Dates are Perth date keys (YYYY-MM-DD) and times are 24-hour Perth times (HH:MM). */
export type AppointmentSchedule = {
  date: string;
  startAt: string;
  endAt: string;
  attendanceState: string;
  flag: string | null;
};

export type AppointmentClientSummary = {
  name: string | null;
  clientType: string | null;
  timeZone: string | null;
};

export type UpcomingAppointment = AppointmentSchedule & {
  /** Null when Zanda gives no usable ID: the appointment is listed but cannot be opened. */
  id: number | null;
  location: string | null;
  /** One entry per linked client, null where the profile could not be read. */
  clients: (AppointmentClientSummary | null)[];
};

export type AppointmentClientDetail = AppointmentClientSummary & {
  id: number | null;
  pronouns: string | null;
  age: number | null;
  alert: string | null;
  status: string | null;
  since: string | null;
  email: string | null;
  phone: string | null;
};

export type AppointmentDetail = AppointmentSchedule & {
  id: number;
  practitioner: string | null;
  location: string | null;
  recurring: boolean;
  reminder: boolean | null;
  clients: (AppointmentClientDetail | null)[];
  /** Null when Zanda did not report linked invoices; entries are null where an invoice could not be read. */
  invoices: (AppointmentInvoice | null)[] | null;
};

/**
 * Follow-up for an ended session: no attendance outcome, no completed clinical note (`draft` when
 * only a draft exists) or no linked invoice.
 */
export const reviewIssues = ["outcome", "note", "draft", "invoice"] as const;
export type ReviewIssue = (typeof reviewIssues)[number];

export type ReviewNoteTarget = { clientNumber: number; noteNumber: number | null };

type ReviewSession = AppointmentSchedule & {
  id: number;
  clients: (AppointmentClientSummary | null)[];
  issues: ReviewIssue[];
  noteTarget: ReviewNoteTarget | null;
};

export type UnverifiedBooking = {
  date: string;
  startAt: string;
  reason: "booking" | "outcome" | "note" | "invoice" | "links";
};

/** Sessions that ended from the start of the Perth date `since` through the check at `asOf`. */
export type PracticeReview = {
  asOf: number;
  since: string;
  /** Ended bookings where incomplete links or unfamiliar attendance prevent a conclusive check. */
  unverified: UnverifiedBooking[];
  /** Newest first. */
  sessions: ReviewSession[];
  /** False when clinical notes could not be read, so no session carries a note issue. */
  notesChecked: boolean;
};

function isLinkedList(value: unknown, isItem: (item: unknown) => boolean) {
  return Array.isArray(value) && value.every(item => item === null || isItem(item));
}

function isClientSummary(value: unknown) {
  return isRecord(value) && isNullableString(value.name)
    && isNullableString(value.clientType) && isNullableString(value.timeZone);
}

function isClientDetail(value: unknown) {
  return isRecord(value) && isClientSummary(value)
    && isNullableId(value.id)
    && (value.age === null || isCount(value.age))
    && isNullableString(value.pronouns) && isNullableString(value.alert)
    && isNullableString(value.status) && isNullableString(value.email) && isNullableString(value.phone)
    && isNullableDate(value.since);
}

function hasSchedule(value: Record<string, unknown>) {
  return isDateKey(value.date)
    && isAppointmentTime(value.startAt) && isAppointmentTime(value.endAt)
    && typeof value.attendanceState === "string" && isNullableString(value.flag);
}

export function isAppointmentSchedule(value: unknown): value is AppointmentSchedule {
  return isRecord(value) && hasSchedule(value);
}

function isUpcomingAppointment(value: unknown): value is UpcomingAppointment {
  return isRecord(value) && hasSchedule(value)
    && isNullableId(value.id)
    && isNullableString(value.location)
    && isLinkedList(value.clients, isClientSummary);
}

function isAppointmentDetail(value: unknown, expectedId: number): value is AppointmentDetail {
  return isRecord(value) && value.id === expectedId && hasSchedule(value)
    && isNullableString(value.practitioner) && isNullableString(value.location)
    && typeof value.recurring === "boolean" && (value.reminder === null || typeof value.reminder === "boolean")
    && isLinkedList(value.clients, isClientDetail)
    && (value.invoices === null || isLinkedList(value.invoices, isAppointmentInvoice));
}

export function readUpcomingAppointments(body: unknown): UpcomingAppointment[] | undefined {
  return isRecord(body) && Array.isArray(body.appointments) && body.appointments.every(isUpcomingAppointment)
    ? body.appointments
    : undefined;
}

function isPersonalAppointment(value: unknown): value is PersonalAppointment {
  return isRecord(value) && isCount(value.start) && isCount(value.finish)
    && value.finish > value.start && isNullableString(value.title);
}

export function readPersonalAppointments(body: unknown): PersonalAppointment[] | undefined {
  return isRecord(body) && Array.isArray(body.personal) && body.personal.every(isPersonalAppointment)
    ? body.personal
    : undefined;
}

export function readAppointmentDetail(body: unknown, expectedId: number | null): AppointmentDetail | undefined {
  return expectedId !== null && isRecord(body) && isAppointmentDetail(body.appointment, expectedId)
    ? body.appointment
    : undefined;
}

function isReviewSession(value: unknown) {
  return isRecord(value) && hasSchedule(value) && isZandaId(value.id)
    && isLinkedList(value.clients, isClientSummary)
    && (value.noteTarget === null || (isRecord(value.noteTarget) && isZandaId(value.noteTarget.clientNumber)
      && isNullableId(value.noteTarget.noteNumber)))
    && Array.isArray(value.issues) && value.issues.length > 0
    && value.issues.every(issue => reviewIssues.some(known => known === issue));
}

export function readPracticeReview(body: unknown): PracticeReview | undefined {
  const review = isRecord(body) ? body.review : undefined;
  if (!isRecord(review)) return;
  const { since, sessions, notesChecked } = review;
  if (!isDateKey(since) || !isCount(review.asOf) || !Number.isFinite(new Date(review.asOf).valueOf())
    || !Array.isArray(review.unverified)
    || !review.unverified.every(row => isRecord(row) && isDateKey(row.date) && isAppointmentTime(row.startAt)
      && typeof row.reason === "string" && ["booking", "outcome", "note", "invoice", "links"].includes(row.reason))
    || typeof notesChecked !== "boolean"
    || !Array.isArray(sessions) || !sessions.every(isReviewSession)) return;
  return review as PracticeReview;
}
