import { isAnalyticsDateKey } from "./analyticsContract.ts";

/**
 * The private appointments API, shared by its server handler and the dashboard pages.
 * Dates are Perth date keys (`YYYY-MM-DD`) and times are 24-hour Perth times (`HH:MM`).
 */

export const appointmentsApiPath = "/api/analytics/appointments";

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

type AppointmentSchedule = {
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
  /** One entry per linked client, null where the profile could not be read. */
  clients: (AppointmentClientSummary | null)[];
  /** The unfiltered Zanda record, present only when requested with `?raw=1`. */
  raw?: Record<string, unknown>;
};

export type AppointmentClientDetail = AppointmentClientSummary & {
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

/** Zanda IDs are positive 32-bit integers, given as numbers or as digit strings. */
export function parseZandaId(value: unknown): number | null {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : value;
  return typeof id === "number" && Number.isInteger(id) && id > 0 && id <= 2_147_483_647 ? id : null;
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
    && (value.id === null || parseZandaId(value.id) === value.id)
    && isLinkedList(value.clients, isClientSummary)
    && (value.raw === undefined || isRecord(value.raw));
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

export function readAppointmentsFailureReason(body: unknown): ZandaFailureReason | null {
  const reason = isRecord(body) ? body.reason : undefined;
  return zandaFailureReasons.find((known) => known === reason) ?? null;
}
