import { parseZandaId } from "../../contracts/appointmentContract.ts";
import {
  cents, dateOf, isRecord, linkedId, readSchedule, text, withdrawnAttendanceStates, type ZandaRecord,
} from "./records.ts";

// These guards narrow the original JSON. Only fields used by the integration are described.
export type RecordGuard<T extends ZandaRecord> = (record: ZandaRecord) => record is T;
export type Resource<T> = { data: T };
export type Page<T> = {
  items: Resource<T>[];
  pageSize: number | string;
  hasNextPage: boolean;
  nextCursor?: unknown;
};

export function isResource<T extends ZandaRecord>(
  body: unknown, accepts: RecordGuard<T>, id?: number,
): body is Resource<T> {
  if (!isRecord(body) || !isRecord(body.data)) return false;
  // Some linked records omit the ID. Never accept a conflicting one.
  return (id === undefined || body.data.id === undefined || parseZandaId(body.data.id) === id)
    && accepts(body.data);
}

export function isPage<T extends ZandaRecord>(
  body: unknown, accepts: RecordGuard<T>, requestedSize: number,
): body is Page<T> {
  if (!isRecord(body)) return false;
  const { pageSize, hasNextPage, items } = body;
  const size = typeof pageSize === "string" && /^\d+$/.test(pageSize) ? Number(pageSize) : pageSize;
  return typeof size === "number" && Number.isInteger(size) && size >= 1 && size <= requestedSize
    && typeof hasNextPage === "boolean" && Array.isArray(items) && items.length <= size
    && items.every(item => isResource(item, accepts));
}

function optionalString(value: unknown) {
  return value == null || typeof value === "string";
}

function optionalName(value: unknown) {
  return value == null || (isRecord(value) && optionalString(value.name));
}

type Named = { name?: string | null };
export type Profile = ZandaRecord & {
  firstName?: string | null;
  preferredName?: string | null;
  lastName?: string | null;
  timeZone?: string | null;
  customCategory?: Named | null;
  customStatus?: Named | null;
  pronouns?: Named | null;
  alertNote?: string | null;
  dateOfBirth?: string | null;
  dateAdded?: string | null;
  emailAddress?: string | null;
  mobileTelephone?: string | null;
  homeTelephone?: string | null;
};

export function isProfile(row: ZandaRecord): row is Profile {
  return (linkedId(row) !== null || [row.firstName, row.preferredName, row.lastName].some(text))
    && [row.firstName, row.preferredName, row.lastName, row.timeZone, row.alertNote, row.dateOfBirth,
      row.dateAdded, row.emailAddress, row.mobileTelephone, row.homeTelephone].every(optionalString)
    && [row.customCategory, row.customStatus, row.pronouns].every(optionalName);
}

export type Appointment = ZandaRecord & {
  date: string;
  startAt: string;
  endAt: string;
  attendanceState: string;
  isActive?: boolean;
  notes?: string | null;
  scheduleReminder?: boolean | null;
};

export function isAppointment(row: ZandaRecord): row is Appointment {
  return readSchedule(row) !== null
    && (row.isActive === undefined || typeof row.isActive === "boolean")
    && (row.scheduleReminder == null || typeof row.scheduleReminder === "boolean")
    && optionalString(row.notes);
}

export type AppointmentRow = ZandaRecord & { isActive: boolean; attendanceState: string };

export function isScheduledAppointment(row: ZandaRecord): row is AppointmentRow {
  // Removed slots can lack a schedule. They must not obscure the rest of the week.
  return typeof row.isActive === "boolean" && typeof row.attendanceState === "string"
    && (!row.isActive || withdrawnAttendanceStates.has(row.attendanceState) || isAppointment(row));
}

export type Invoice = ZandaRecord & {
  isActive: boolean;
  totalCharges?: number | string | null;
  totalPayments?: number | string | null;
  invoiceNumber?: number | string | null;
  emailedAt?: string | null;
  invoiceDate?: string | null;
  invoiceDueDate?: string | null;
};

function optionalNumberOrText(value: unknown) {
  return typeof value === "number" || optionalString(value);
}

export function isInvoice(row: ZandaRecord): row is Invoice {
  return typeof row.isActive === "boolean"
    && [row.totalCharges, row.totalPayments, row.invoiceNumber].every(optionalNumberOrText)
    && [row.emailedAt, row.invoiceDate, row.invoiceDueDate].every(optionalString);
}

/** A scan can report an unverified invoice without retaining the bad page for the next scan. */
export function hasInvoiceAmounts(row: Invoice) {
  return !row.isActive || (cents(row.totalCharges) !== null && cents(row.totalPayments) !== null
    && [row.emailedAt, row.invoiceDate, row.invoiceDueDate].every(value => value == null || dateOf(value) !== null));
}

export function isLocation(row: ZandaRecord): row is ZandaRecord & {
  name: string; serviceModality: string; isActive: boolean;
} {
  return typeof row.name === "string" && typeof row.serviceModality === "string" && typeof row.isActive === "boolean";
}

export function isForm(row: ZandaRecord): row is ZandaRecord & { name: string; status: "Draft" | "Completed" } {
  return !!text(row.name) && (row.status === "Draft" || row.status === "Completed") && linkedId(row.client) !== null;
}

export type Note = ZandaRecord & { type: string; status: string };

export function isNote(row: ZandaRecord): row is Note {
  return linkedId(row) !== null && typeof row.type === "string" && typeof row.status === "string"
    && linkedId(row.client) !== null && linkedId(row.appointment) !== null;
}

export function isNoteDetail(row: ZandaRecord): row is Note & { sections: unknown[] } {
  return isNote(row) && Array.isArray(row.sections);
}
