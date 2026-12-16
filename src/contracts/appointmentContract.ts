import { isAnalyticsDateKey } from "./analyticsContract.ts";
import { isAppointmentInvoice, type AppointmentInvoice } from "./billingContract.ts";
import { isAppointmentTime, isCount, isNullableString, isRecord, isZandaId } from "./zandaContract.ts";

export const overviewDaysAhead = 7;
/** Earlier appointments a briefing checks for the previous completed session. */
export const briefingHistoryLimit = 25;
/** Past Perth days the practice review checks, and the days after today it searches for a client's next booking. */
export const reviewDaysBack = 28;
export const reviewDaysAhead = 42;
/** Shorter bookings, such as a free consult, are checked for an outcome only. */
export const reviewMinimumMinutes = 30;

/** Dates are Perth date keys (YYYY-MM-DD) and times are 24-hour Perth times (HH:MM). */
export type AppointmentSchedule = {
  date: string;
  startAt: string;
  endAt: string;
  attendanceState: string;
  flag: string | null;
};

/** Bookings in these states no longer occupy their slot. */
export const withdrawnAttendanceStates: ReadonlySet<string> = new Set(["Cancelled", "Late Cancellation", "Rescheduled"]);

/** Zanda has recorded the outcome of these bookings. */
export const concludedAttendanceStates: ReadonlySet<string> = new Set(["Completed", "No Show"]);

/** States Zanda leaves on a client booking until its outcome is recorded. */
export const awaitingOutcomeStates: ReadonlySet<string> = new Set(["Pending", "Confirmed", "Arrived", "Undetermined"]);

/** Western Australia has no daylight saving, so a Perth local date-time converts with a fixed offset. */
export function perthTimestamp(localDateTime: string) {
  return Date.parse(`${localDateTime}+08:00`);
}

/** Epoch milliseconds for a booking. An end time before the start finishes the next day. */
export function sessionTimes({ date, startAt, endAt }: Pick<AppointmentSchedule, "date" | "startAt" | "endAt">) {
  const start = perthTimestamp(`${date}T${startAt}`);
  const end = perthTimestamp(`${date}T${endAt}`);
  const overnight = end < start;
  const finish = overnight ? end + 86_400_000 : end;
  return { start, finish, minutes: (finish - start) / 60_000, overnight };
}

export type AppointmentClientSummary = {
  name: string | null;
  clientType: string | null;
  timeZone: string | null;
};

export type UpcomingAppointment = AppointmentSchedule & {
  /** Null when Zanda gives no usable ID: the appointment is listed but cannot be opened. */
  id: number | null;
  location: string | null;
  group: string | null;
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
  group: string | null;
  recurring: boolean;
  reminder: boolean | null;
  clients: (AppointmentClientDetail | null)[];
  /** Null when Zanda did not report linked invoices; entries are null where an invoice could not be read. */
  invoices: (AppointmentInvoice | null)[] | null;
};

export type SessionNote = {
  name: string;
  status: "Completed" | "Draft";
  author: string | null;
  sections: { label: string | null; fields: { label: string | null; text: string }[] }[];
};

export type BriefingForm = {
  name: string;
  status: "Completed" | "Draft";
  date: string | null;
  expiry: string | null;
};

/** Null collections mean unavailable. Empty collections are successful reads with no matches. */
export type AppointmentBriefing = {
  appointmentId: number;
  clientId: number;
  bookingNote: string | null;
  history: {
    recent: AppointmentSchedule[];
    previous: (AppointmentSchedule & { note: SessionNote | "unavailable" | null }) | null;
  } | null;
  upcoming: AppointmentSchedule[] | null;
  forms: BriefingForm[] | null;
  otherOverdue: { count: number; balance: number } | null;
};

/**
 * Follow-up for an ended session: no attendance outcome, no completed clinical note (`draft` when
 * only a draft exists) or no linked invoice.
 */
const reviewIssues = ["outcome", "note", "draft", "invoice"] as const;
export type ReviewIssue = (typeof reviewIssues)[number];

export type ReviewNoteTarget = { clientNumber: number; noteNumber: number | null };

/** The staff site uses the practice's client and note numbers. API IDs are only for matching. */
export function zandaNotesUrl({ clientNumber, noteNumber }: ReviewNoteTarget) {
  const url = `https://my.zandahealth.com/Profile/${clientNumber}/Notes`;
  return noteNumber === null ? url : `${url}#cp${noteNumber}`;
}

type ReviewSession = AppointmentSchedule & {
  id: number;
  clients: (AppointmentClientSummary | null)[];
  issues: ReviewIssue[];
  noteTarget: ReviewNoteTarget | null;
};

/** A client seen in the review period with nothing booked in the following weeks. */
type UnbookedClient = {
  client: AppointmentClientSummary | null;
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
    && (value.since === null || isAnalyticsDateKey(value.since));
}

function hasSchedule(value: Record<string, unknown>) {
  return isAnalyticsDateKey(value.date)
    && isAppointmentTime(value.startAt) && isAppointmentTime(value.endAt)
    && typeof value.attendanceState === "string" && isNullableString(value.flag);
}

function isUpcomingAppointment(value: unknown): value is UpcomingAppointment {
  return isRecord(value) && hasSchedule(value)
    && (value.id === null || isZandaId(value.id))
    && isNullableString(value.location) && isNullableString(value.group)
    && isLinkedList(value.clients, isClientSummary);
}

function isAppointmentDetail(value: unknown, expectedId: number): value is AppointmentDetail {
  return isRecord(value) && value.id === expectedId && hasSchedule(value)
    && isNullableString(value.practitioner) && isNullableString(value.location) && isNullableString(value.group)
    && typeof value.recurring === "boolean" && (value.reminder === null || typeof value.reminder === "boolean")
    && isLinkedList(value.clients, isClientDetail)
    && (value.invoices === null || isLinkedList(value.invoices, isAppointmentInvoice));
}

export function readUpcomingAppointments(body: unknown): UpcomingAppointment[] | undefined {
  return isRecord(body) && Array.isArray(body.appointments) && body.appointments.every(isUpcomingAppointment)
    ? body.appointments
    : undefined;
}

export function readAppointmentDetail(body: unknown, expectedId: number | null): AppointmentDetail | undefined {
  return expectedId !== null && isRecord(body) && isAppointmentDetail(body.appointment, expectedId)
    ? body.appointment
    : undefined;
}

function isSessionNote(value: unknown) {
  return isRecord(value) && typeof value.name === "string" && isNullableString(value.author)
    && (value.status === "Completed" || value.status === "Draft")
    && Array.isArray(value.sections) && value.sections.every(section =>
      isRecord(section) && isNullableString(section.label) && Array.isArray(section.fields)
      && section.fields.every(field => isRecord(field) && isNullableString(field.label) && typeof field.text === "string"));
}

function isScheduleList(value: unknown) {
  return Array.isArray(value) && value.every(item => isRecord(item) && hasSchedule(item));
}

function isBriefing(value: unknown, appointmentId: number, clientId: number): value is AppointmentBriefing {
  if (!isRecord(value) || value.appointmentId !== appointmentId || value.clientId !== clientId) return false;
  const { history, upcoming, forms, otherOverdue } = value;
  if (history !== null) {
    if (!isRecord(history) || !isScheduleList(history.recent)) return false;
    const previous = history.previous;
    if (previous !== null) {
      if (!isRecord(previous) || !hasSchedule(previous) || previous.attendanceState !== "Completed") return false;
      if (previous.note !== null && previous.note !== "unavailable" && !isSessionNote(previous.note)) return false;
    }
  }
  return isNullableString(value.bookingNote)
    && (upcoming === null || isScheduleList(upcoming))
    && (otherOverdue === null || (isRecord(otherOverdue)
      && isCount(otherOverdue.count) && isCount(otherOverdue.balance)))
    && (forms === null || (Array.isArray(forms) && forms.every(form => isRecord(form)
      && typeof form.name === "string" && (form.status === "Completed" || form.status === "Draft")
      && (form.date === null || isAnalyticsDateKey(form.date)) && (form.expiry === null || isAnalyticsDateKey(form.expiry)))));
}

export function readAppointmentBriefing(body: unknown, appointmentId: number, clientId: number) {
  return isRecord(body) && isBriefing(body.briefing, appointmentId, clientId) ? body.briefing : undefined;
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
  return isRecord(value) && (value.client === null || isClientSummary(value.client))
    && isRecord(value.last) && hasSchedule(value.last) && (value.last.id === null || isZandaId(value.last.id));
}

export function readPracticeReview(body: unknown): PracticeReview | undefined {
  const review = isRecord(body) ? body.review : undefined;
  if (!isRecord(review)) return;
  const { since, until, sessions, notesChecked, unbooked, attendance } = review;
  if (!isAnalyticsDateKey(since) || !isAnalyticsDateKey(until) || since > until || typeof notesChecked !== "boolean"
    || !Array.isArray(sessions) || !sessions.every(isReviewSession)
    || !Array.isArray(unbooked) || !unbooked.every(isUnbookedClient)
    || !isRecord(attendance) || !["completed", "minutes", "noShow", "lateCancellation", "cancelled"]
      .every(key => isCount(attendance[key]))) return;
  return review as PracticeReview;
}
