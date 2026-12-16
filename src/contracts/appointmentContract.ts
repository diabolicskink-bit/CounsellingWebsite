import { isAnalyticsDateKey } from "./analyticsContract.ts";

/**
 * The private appointments API, shared by its server handler and the dashboard pages.
 * Dates are Perth date keys (`YYYY-MM-DD`) and times are 24-hour Perth times (`HH:MM`).
 */

export const appointmentsApiPath = "/api/analytics/appointments";
export const zandaRefreshHeader = "x-zanda-refresh";
export const overviewDaysAhead = 7;
/** Earlier appointments a briefing checks for the previous completed session. */
export const briefingHistoryLimit = 25;

/** The request for each dashboard view. The handler accepts exactly these query shapes. */
export const appointmentsApiUrls = {
  upcoming: appointmentsApiPath,
  outstanding: `${appointmentsApiPath}?outstanding=1`,
  billing: `${appointmentsApiPath}?billing=1`,
  appointment: (id: number) => `${appointmentsApiPath}?id=${id}`,
  briefing: (id: number, clientId: number) => `${appointmentsApiPath}?id=${id}&brief=${clientId}`,
};

export const zandaFailureReasons = [
  "configuration",
  "access",
  "rate_limited",
  "timeout",
  "unavailable",
  "rejected",
  "invalid_response",
  "page_limit",
] as const;

export type ZandaFailureReason = (typeof zandaFailureReasons)[number];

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

const invoiceStatuses = ["Credit", "No charge", "Paid", "Part paid", "Unpaid"] as const;
export type InvoiceStatus = (typeof invoiceStatuses)[number];

export type AppointmentInvoice =
  | { status: "Deleted" }
  | {
      status: InvoiceStatus;
      /** Whole cents. A negative balance is a credit. */
      charges: number;
      paid: number;
      balance: number;
      number: string | null;
      payer: string | null;
      issued: string | null;
      due: string | null;
      emailed: string | null;
      items: string[];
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

export type UpcomingAppointmentsApiResponse = { appointments: UpcomingAppointment[] };
export type AppointmentDetailApiResponse = { appointment: AppointmentDetail };
export type AppointmentsApiFailure = { error: string; reason?: ZandaFailureReason };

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

export type AppointmentBriefingApiResponse = { briefing: AppointmentBriefing };

/** Zanda IDs are positive 32-bit integers, given as numbers or as digit strings. */
export function parseZandaId(value: unknown): number | null {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : value;
  return typeof id === "number" && Number.isInteger(id) && id > 0 && id <= 2_147_483_647 ? id : null;
}

/** An ID that is already a number, as the server returns them. */
export function isZandaId(value: unknown): value is number {
  return typeof value === "number" && parseZandaId(value) === value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown) {
  return value === null || typeof value === "string";
}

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
    && (value.age === null || Number.isInteger(value.age))
    && isNullableString(value.pronouns) && isNullableString(value.alert)
    && isNullableString(value.status) && isNullableString(value.email) && isNullableString(value.phone)
    && (value.since === null || isAnalyticsDateKey(value.since));
}

function isInvoice(value: unknown) {
  if (!isRecord(value)) return false;
  if (value.status === "Deleted") return true;
  return invoiceStatuses.some(status => status === value.status)
    && [value.charges, value.paid, value.balance].every(Number.isSafeInteger)
    && [value.issued, value.due, value.emailed].every(date => date === null || isAnalyticsDateKey(date))
    && isNullableString(value.number) && isNullableString(value.payer)
    && Array.isArray(value.items) && value.items.every(item => typeof item === "string");
}

function hasSchedule(value: Record<string, unknown>) {
  return isAnalyticsDateKey(value.date)
    && typeof value.startAt === "string" && typeof value.endAt === "string"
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
    && (value.invoices === null || isLinkedList(value.invoices, isInvoice));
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
      && Number.isSafeInteger(otherOverdue.count) && Number.isSafeInteger(otherOverdue.balance)))
    && (forms === null || (Array.isArray(forms) && forms.every(form => isRecord(form)
      && typeof form.name === "string" && (form.status === "Completed" || form.status === "Draft")
      && (form.date === null || isAnalyticsDateKey(form.date)) && (form.expiry === null || isAnalyticsDateKey(form.expiry)))));
}

export function readAppointmentBriefing(body: unknown, appointmentId: number, clientId: number) {
  return isRecord(body) && isBriefing(body.briefing, appointmentId, clientId) ? body.briefing : undefined;
}

export function readAppointmentsFailureReason(body: unknown): ZandaFailureReason | null {
  const reason = isRecord(body) ? body.reason : undefined;
  return zandaFailureReasons.find((known) => known === reason) ?? null;
}
