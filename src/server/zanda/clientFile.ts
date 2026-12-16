import { withdrawnAttendanceStates } from "../../contracts/appointmentContract.ts";
import {
  type ClientFile,
  type ClientInvoice,
  type ClientNote,
  type ClientProfile,
  type ClientSession,
  type SessionNote,
} from "../../contracts/clientContract.ts";
import { isRecord, isZandaId, parseZandaId } from "../../contracts/zandaContract.ts";
import { readActiveBooking } from "./appointments.ts";
import { zandaFailure, type Profile, type ZandaFailure } from "./contracts.ts";
import { invoiceNumber, invoiceTotals } from "./invoices.ts";
import { dateOf, linkedId, linkedIds, nameOf, readSchedule, text, type ZandaRecord } from "./records.ts";
import type { ZandaTransport } from "./transport.ts";

const unpaidInvoiceLimit = 100;

/** Every client read starts by confirming, live, that the client belongs to the booking. */
async function verifiedBooking(zanda: ZandaTransport, appointmentId: number, clientId: number) {
  if (!isZandaId(clientId)) return zandaFailure("rejected");
  const result = await readActiveBooking(zanda, appointmentId);
  if (result.type === "failed") return result;
  return result.clientIds.includes(clientId) ? result : zandaFailure("rejected");
}

function listOf<Item>(value: unknown, read: (item: ZandaRecord) => Item | null) {
  return Array.isArray(value) ? value.filter(isRecord).map(read).filter((item): item is Item => item !== null) : [];
}

/** The full date of birth is returned for the owner's view. Nothing here is stored. */
function toClientProfile(profile: Profile): ClientProfile {
  const firstName = text(profile.firstName);
  const preferredName = text(profile.preferredName);
  const country = text(profile.country);
  const place = [profile.city, profile.state, profile.postalCode].map(text).filter(Boolean).join(" ");
  const phones: [string, unknown][] = [
    ["Mobile", profile.mobileTelephone], ["Home", profile.homeTelephone], ["Work", profile.workTelephone],
  ];
  return {
    clientNumber: parseZandaId(profile.clientNumber),
    fullName: [profile.salutation, profile.firstName, profile.middleName, profile.lastName]
      .map(text).filter(Boolean).join(" ") || null,
    preferredName: preferredName !== firstName ? preferredName : null,
    birthDate: dateOf(profile.dateOfBirth),
    genderIdentity: text(profile.genderIdentity),
    identity: text(profile.identity),
    occupation: text(profile.occupation),
    address: [text(profile.streetAddress), place, country === "AU" ? null : country].filter(Boolean).join(", ") || null,
    phones: phones.flatMap(([label, value]) => {
      const number = text(value);
      return number ? [{ label, number }] : [];
    }),
    classifications: listOf(profile.clientClassifications, item => text(item.name)),
    insurers: listOf(profile.clientInsurers, item => {
      const insurer = text(item.insurerName);
      const policy = text(item.policyName);
      return insurer && (policy ? `${insurer} · ${policy}` : insurer);
    }),
    source: nameOf(profile.marketingSource),
    fields: listOf(profile.customProfileFields, field => {
      const name = text(field.name);
      const value = text(field.value);
      return name && value ? { name, value } : null;
    }),
    archived: profile.isArchived === true,
  };
}

/** Every active booking for the client, oldest first. */
async function clientSessions(zanda: ZandaTransport, clientId: number) {
  const result = await zanda.listRecords(zanda.endpoints.appointments, {
    clientId: String(clientId), isActive: "true", sort: "dateFrom:asc",
  });
  if (result.type === "failed") return null;

  const sessions = new Map<number, ClientSession>();
  for (const record of result.records) {
    if (!record.isActive || text(record.clientCapacity) === "Personal Appointment") continue;
    const id = linkedId(record);
    const schedule = readSchedule(record);
    // Withdrawn bookings can lose their time. Any other gap makes the history unreliable.
    if (!schedule && withdrawnAttendanceStates.has(record.attendanceState)) continue;
    if (!id || !schedule || !linkedIds(record.clients)?.includes(clientId)) return null;

    sessions.set(id, { id, ...schedule.fields, location: nameOf(record.location), reason: nameOf(record.cancellationReason) });
  }
  return [...sessions.values()].sort((a, b) => `${a.date}T${a.startAt}`.localeCompare(`${b.date}T${b.startAt}`));
}

/** Both note types, as listed. The listing omits note text. */
async function clientNotes(zanda: ZandaTransport, clientId: number) {
  const result = await zanda.listRecords(zanda.endpoints.notes, { clientId: String(clientId), sort: "dateCreated:desc" });
  if (result.type === "failed") return null;

  const notes: ClientNote[] = [];
  for (const note of result.records) {
    const id = linkedId(note);
    if (!id || linkedId(note.client) !== clientId) return null;
    const { type, status } = note;
    if ((type !== "Clinical" && type !== "Admin") || (status !== "Completed" && status !== "Draft")) continue;
    notes.push({
      id, number: parseZandaId(note.noteNumber), name: text(note.name) ?? `${type} note`, type, status,
      date: dateOf(note.activityDate), appointmentId: linkedId(note.appointment), author: text(note.createdBy),
    });
  }
  // Latest activity first. Undated notes go last, keeping Zanda's creation order.
  return notes.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

function noteFieldText(field: ZandaRecord) {
  if (["signature", "drawing", "fileUpload", "information"].includes(String(field.type))) return null;
  const { value } = field;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(", ") || null;
  return text(value);
}

/** One note's text, verified to belong to the client. */
async function readNote(
  zanda: ZandaTransport, clientId: number, noteId: number,
): Promise<{ type: "loaded"; note: SessionNote } | ZandaFailure> {
  const result = await zanda.getRecord(zanda.endpoints.note, noteId);
  if (result.type === "failed") return result;
  const note = result.record;
  if (linkedId(note) !== noteId || linkedId(note.client) !== clientId) return zandaFailure("rejected");
  const { type, status } = note;
  if ((type !== "Clinical" && type !== "Admin") || (status !== "Completed" && status !== "Draft")) {
    return zandaFailure("invalid_response");
  }

  const sections: SessionNote["sections"] = [];
  for (const section of note.sections) {
    const fields = [];
    for (const field of section.fields) {
      const value = noteFieldText(field);
      if (value) fields.push({ label: text(field.label), text: value });
    }
    if (fields.length) sections.push({ label: text(section.label), fields });
  }
  return { type: "loaded", note: { name: text(note.name) ?? `${type} note`, author: text(note.createdBy), status, sections } };
}

/** Only complete, verified results are returned. */
async function unpaidInvoices(zanda: ZandaTransport, clientId: number) {
  const page = await zanda.getPage(zanda.endpoints.invoices, unpaidInvoiceLimit, {
    clientId: String(clientId), isActive: "true", isPaid: "false",
  });
  if (page.type === "failed" || page.hasNextPage) return null;

  const invoices: ClientInvoice[] = [];
  const seen = new Set<number>();
  for (const invoice of page.records) {
    const id = linkedId(invoice);
    if (!id || linkedId(invoice.providedTo) !== clientId) return null;
    if (!invoice.isActive || seen.has(id)) continue;
    seen.add(id);
    const totals = invoiceTotals(invoice);
    const emailed = dateOf(invoice.emailedAt);
    if (!totals || (invoice.emailedAt != null && !emailed)) return null;
    if (totals.balance <= 0) continue;
    const session = isRecord(invoice.appointment) ? invoice.appointment : null;
    invoices.push({
      number: invoiceNumber(invoice),
      date: dateOf(session?.appointmentStart) ?? dateOf(invoice.invoiceDate),
      due: dateOf(invoice.invoiceDueDate),
      balance: totals.balance,
      emailed,
      appointmentId: linkedId(session),
    });
  }
  return invoices.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
}

export async function loadClientFile(
  zanda: ZandaTransport, appointmentId: number, clientId: number,
): Promise<{ type: "loaded"; file: ClientFile } | ZandaFailure> {
  const booking = await verifiedBooking(zanda, appointmentId, clientId);
  if (booking.type === "failed") return booking;

  const [profile, sessions, notes, unpaid] = await Promise.all([
    zanda.getRecord(zanda.endpoints.profile, clientId),
    clientSessions(zanda, clientId),
    clientNotes(zanda, clientId),
    unpaidInvoices(zanda, clientId),
  ]);

  // Open on the newest clinical note up to this booking: the last session's before it, its own after.
  const { date } = booking.schedule.fields;
  const target = notes?.find(note => note.type === "Clinical" && (note.date ?? "") <= date);
  let opening: ClientFile["opening"] = null;
  if (target) {
    const result = await readNote(zanda, clientId, target.id);
    opening = { noteId: target.id, note: result.type === "loaded" ? result.note : "unavailable" };
  }

  return {
    type: "loaded",
    file: {
      appointmentId,
      clientId,
      bookingNote: text(booking.record.notes),
      profile: profile.type === "loaded" ? toClientProfile(profile.record) : null,
      sessions,
      notes,
      opening,
      unpaid,
    },
  };
}

/** A note the page steps to after loading the file. Membership is checked again first. */
export async function loadClientNote(zanda: ZandaTransport, appointmentId: number, clientId: number, noteId: number) {
  if (!isZandaId(noteId)) return zandaFailure("rejected");
  const booking = await verifiedBooking(zanda, appointmentId, clientId);
  if (booking.type === "failed") return booking;
  const result = await readNote(zanda, clientId, noteId);
  return result.type === "failed" ? result : { type: "loaded" as const, note: { id: noteId, ...result.note } };
}
