import { isAnalyticsDateKey } from "./analyticsContract.ts";
import { isAppointmentSchedule, sessionTimes, type AppointmentSchedule } from "./appointmentContract.ts";
import { isCount, isNullableString, isRecord, isZandaId } from "./zandaContract.ts";

/** A note's text fields as received, rendered as plain text. Attachments and drawings are omitted. */
export type SessionNote = {
  name: string;
  status: "Completed" | "Draft";
  author: string | null;
  sections: { label: string | null; fields: { label: string | null; text: string }[] }[];
};

export type ClientSession = AppointmentSchedule & {
  id: number;
  location: string | null;
  /** The cancellation reason recorded in Zanda. */
  reason: string | null;
};

export type ClientNote = {
  id: number;
  /** The number staff see in Zanda. */
  number: number | null;
  name: string;
  type: "Clinical" | "Admin";
  status: "Completed" | "Draft";
  /** The note's activity date. */
  date: string | null;
  /** The client's booking. A group note is matched to the client's own booking where Zanda links it. */
  appointmentId: number | null;
  author: string | null;
};

export type ClientProfile = {
  /** The number in the staff site's profile URLs. */
  clientNumber: number | null;
  /** Salutation, first, middle and last names. */
  fullName: string | null;
  /** Only when it differs from the first name. */
  preferredName: string | null;
  birthDate: string | null;
  genderIdentity: string | null;
  /** Zanda's identity note. */
  identity: string | null;
  occupation: string | null;
  address: string | null;
  phones: { label: string; number: string }[];
  classifications: string[];
  insurers: string[];
  /** How the client found the practice. */
  source: string | null;
  /** The practice's custom profile fields that have a value, in Zanda's order. */
  fields: { name: string; value: string }[];
  archived: boolean;
};

export type ClientInvoice = {
  number: string | null;
  /** The session date, or the invoice date when no session is linked. */
  date: string | null;
  due: string | null;
  /** Whole cents, always positive. */
  balance: number;
  emailed: string | null;
  appointmentId: number | null;
};

/**
 * Everything the client page shows beyond the booking itself, for one participant. Null
 * collections mean unavailable. Empty collections are successful reads with no matches.
 */
export type ClientFile = {
  appointmentId: number;
  clientId: number;
  bookingNote: string | null;
  profile: ClientProfile | null;
  /** Every active booking, oldest first, including withdrawn bookings that kept their time. */
  sessions: ClientSession[] | null;
  /** Clinical and admin notes, latest activity first. */
  notes: ClientNote[] | null;
  /** The note the page opens on, read with the file. See `openingNote`. */
  opening: { noteId: number; note: SessionNote | "unavailable" } | null;
  /** Unpaid invoices, oldest first. */
  unpaid: ClientInvoice[] | null;
};

type SessionRef = AppointmentSchedule & { id: number };

/**
 * The session to prepare from: the given session once completed, otherwise the client's last
 * completed session that started before it.
 */
export function referenceSession<Session extends SessionRef>(sessions: readonly Session[], anchor: SessionRef) {
  if (anchor.attendanceState === "Completed") return sessions.find(({ id }) => id === anchor.id) ?? anchor;
  const before = sessionTimes(anchor).start;
  let latest: Session | null = null;
  for (const session of sessions) {
    const { start } = sessionTimes(session);
    if (session.attendanceState === "Completed" && start < before && (!latest || start > sessionTimes(latest).start)) {
      latest = session;
    }
  }
  return latest;
}

/** The session's completed clinical note, else its draft. Never another session's note. */
export function sessionNote(notes: readonly ClientNote[], sessionId: number) {
  const clinical = notes.filter(note => note.type === "Clinical" && note.appointmentId === sessionId);
  return clinical.find(note => note.status === "Completed") ?? clinical.find(note => note.status === "Draft") ?? null;
}

/** The server preloads this note and the page opens on it. */
export function openingNote(sessions: readonly ClientSession[], notes: readonly ClientNote[], anchor: SessionRef) {
  const session = referenceSession(sessions, anchor);
  return session ? { session, note: sessionNote(notes, session.id) } : null;
}

const isNullableDate = (value: unknown) => value === null || isAnalyticsDateKey(value);
const isNullableId = (value: unknown) => value === null || isZandaId(value);
const isStringList = (value: unknown) => Array.isArray(value) && value.every(item => typeof item === "string");
const isNoteStatus = (value: unknown) => value === "Completed" || value === "Draft";

function isSessionNote(value: unknown): value is SessionNote {
  return isRecord(value) && typeof value.name === "string" && isNullableString(value.author)
    && isNoteStatus(value.status)
    && Array.isArray(value.sections) && value.sections.every(section =>
      isRecord(section) && isNullableString(section.label) && Array.isArray(section.fields)
      && section.fields.every(field => isRecord(field) && isNullableString(field.label) && typeof field.text === "string"));
}

function isClientSession(value: unknown) {
  if (!isRecord(value) || !isAppointmentSchedule(value)) return false;
  const { id, location, reason } = value as Record<string, unknown>;
  return isZandaId(id) && isNullableString(location) && isNullableString(reason);
}

function isClientNote(value: unknown) {
  return isRecord(value) && isZandaId(value.id) && isNullableId(value.number) && typeof value.name === "string"
    && (value.type === "Clinical" || value.type === "Admin") && isNoteStatus(value.status)
    && isNullableDate(value.date) && isNullableId(value.appointmentId) && isNullableString(value.author);
}

function isClientProfile(value: unknown) {
  if (!isRecord(value)) return false;
  const { phones, fields } = value;
  return isNullableId(value.clientNumber) && isNullableDate(value.birthDate) && typeof value.archived === "boolean"
    && [value.fullName, value.preferredName, value.genderIdentity, value.identity, value.occupation, value.address, value.source]
      .every(isNullableString)
    && isStringList(value.classifications) && isStringList(value.insurers)
    && Array.isArray(phones) && phones.every(phone => isRecord(phone)
      && typeof phone.label === "string" && typeof phone.number === "string")
    && Array.isArray(fields) && fields.every(field => isRecord(field)
      && typeof field.name === "string" && typeof field.value === "string");
}

function isClientInvoice(value: unknown) {
  return isRecord(value) && isNullableString(value.number) && isCount(value.balance) && value.balance > 0
    && isNullableDate(value.date) && isNullableDate(value.due) && isNullableDate(value.emailed)
    && isNullableId(value.appointmentId);
}

function isListOrNull(value: unknown, isItem: (item: unknown) => boolean) {
  return value === null || (Array.isArray(value) && value.every(isItem));
}

export function readClientFile(body: unknown, appointmentId: number, clientId: number): ClientFile | undefined {
  const file = isRecord(body) ? body.file : undefined;
  if (!isRecord(file) || file.appointmentId !== appointmentId || file.clientId !== clientId) return;
  const { opening } = file;
  const valid = isNullableString(file.bookingNote)
    && (file.profile === null || isClientProfile(file.profile))
    && isListOrNull(file.sessions, isClientSession)
    && isListOrNull(file.notes, isClientNote)
    && isListOrNull(file.unpaid, isClientInvoice)
    && (opening === null || (isRecord(opening) && isZandaId(opening.noteId)
      && (opening.note === "unavailable" || isSessionNote(opening.note))));
  return valid ? file as ClientFile : undefined;
}

export function readClientNote(body: unknown, noteId: number): SessionNote | undefined {
  const note = isRecord(body) ? body.note : undefined;
  return isRecord(note) && note.id === noteId && isSessionNote(note) ? note : undefined;
}
