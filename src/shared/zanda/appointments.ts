import { isDateKey } from "../dates.ts";
import { isAppointmentTime, isCount, isNullableString, isRecord, isZandaId } from "./validation.ts";
import { isAppointmentInvoice, type AppointmentInvoice } from "./billing.ts";

export type AppointmentRequest = { appointmentId: number };
export type AppointmentResponse = { appointment: AppointmentDetail };
export type UpcomingResponse = { appointments: UpcomingAppointment[] };
export type PersonalResponse = { personal: PersonalAppointment[] };
export type ReviewResponse = { review: PracticeReview };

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
const reviewIssues = ["outcome", "note", "draft", "invoice"] as const;
export type ReviewIssue = (typeof reviewIssues)[number];

export type ReviewNoteTarget = { clientNumber: number; noteNumber: number | null };

type ReviewSession = AppointmentSchedule & {
  id: number;
  clients: (AppointmentClientSummary | null)[];
  issues: ReviewIssue[];
  noteTarget: ReviewNoteTarget | null;
};

/** A client seen in the review period with nothing booked in the following weeks, whose profile status was checked. */
type UnbookedClient = {
  client: AppointmentClientSummary;
  /** Their latest ended session. */
  last: AppointmentSchedule & { id: number | null };
};

/** Ended sessions between `since` and now, and bookings through `until`, all Perth dates. */
export type PracticeReview = {
  since: string;
  until: string;
  /** Newest first. */
  sessions: ReviewSession[];
  /** False when clinical notes could not be read, so no session carries a note issue. */
  notesChecked: boolean;
  /** Most recently seen first. */
  unbooked: UnbookedClient[];
  /** Unbooked clients left out because their profile could not be read. */
  uncheckedStatuses: number;
  /** Ended individual bookings by outcome. Minutes are the total for completed sessions. */
  attendance: { completed: number; minutes: number; noShow: number; lateCancellation: number; cancelled: number };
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
    && (value.id === null || isZandaId(value.id))
    && (value.age === null || isCount(value.age))
    && isNullableString(value.pronouns) && isNullableString(value.alert)
    && isNullableString(value.status) && isNullableString(value.email) && isNullableString(value.phone)
    && (value.since === null || isDateKey(value.since));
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
    && (value.id === null || isZandaId(value.id))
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
      && (value.noteTarget.noteNumber === null || isZandaId(value.noteTarget.noteNumber))))
    && Array.isArray(value.issues) && value.issues.length > 0
    && value.issues.every(issue => reviewIssues.some(known => known === issue));
}

function isUnbookedClient(value: unknown) {
  return isRecord(value) && isClientSummary(value.client)
    && isRecord(value.last) && hasSchedule(value.last) && (value.last.id === null || isZandaId(value.last.id));
}

export function readPracticeReview(body: unknown): PracticeReview | undefined {
  const review = isRecord(body) ? body.review : undefined;
  if (!isRecord(review)) return;
  const { since, until, sessions, notesChecked, unbooked, attendance } = review;
  if (!isDateKey(since) || !isDateKey(until) || since > until || typeof notesChecked !== "boolean"
    || !Array.isArray(sessions) || !sessions.every(isReviewSession)
    || !isCount(review.uncheckedStatuses) || !Array.isArray(unbooked) || !unbooked.every(isUnbookedClient)
    || !isRecord(attendance) || !["completed", "minutes", "noShow", "lateCancellation", "cancelled"]
      .every(key => isCount(attendance[key]))) return;
  return review as PracticeReview;
}
