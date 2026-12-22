import {
  clinicalNotesByBooking, type ClientFile, type ClientFileRequest, type ClientFileResponse, type ClientInvoice,
  type ClientNote, type ClientNoteRequest, type ClientNoteResponse, type ClientProfile, type ClientSession, type SessionNote,
} from "../../../shared/zanda/client.ts";
import { isZandaId } from "../../../shared/zanda/validation.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Note } from "../endpoints/notes.ts";
import type { Profile } from "../endpoints/profiles.ts";
import { zandaFailure, type Result } from "../errors.ts";
import { readActiveBooking } from "./agenda.ts";

// Match both spellings of the Zanda field label, never the contents of a note.
const confidentialityDiscussed = /^confidentiall?ity\s+discussed[?:]?$/i;

/** Every client read starts by confirming, live, that the client belongs to the booking. */
async function verifiedBooking(zanda: ZandaResources, { appointmentId, clientId }: ClientFileRequest) {
  if (!isZandaId(clientId)) return zandaFailure("rejected");
  const result = await readActiveBooking(zanda, appointmentId, true);
  if (result.type === "failed") return result;
  return result.record.clientIds.includes(clientId) ? result : zandaFailure("rejected");
}

function toClientProfile(profile: Profile): ClientProfile {
  const { clientNumber, fullName, preferredName, birthDate, genderIdentity, identity, occupation, address,
    phones, classifications, insurers, source, archived } = profile;
  const fields = profile.fields.filter(field => !confidentialityDiscussed.test(field.name));
  return { clientNumber, fullName, preferredName, birthDate, genderIdentity, identity, occupation, address,
    phones, classifications, insurers, source, fields, archived };
}

/** Withhold the history if any booking cannot be identified or does not belong to this client. */
async function clientSessions(zanda: ZandaResources, clientId: number) {
  const result = await zanda.appointments.list({ clientId });
  if (result.type === "failed") return null;
  const sessions: ClientSession[] = [];
  for (const { id, personal, fields, location, reason, clientIds } of result.records) {
    if (personal) continue;
    if (!id || !clientIds.includes(clientId)) return null;
    sessions.push({ id, ...fields, location, reason });
  }
  return sessions;
}

function supported(note: Note): note is Note & Pick<ClientNote, "type" | "status"> {
  return (note.type === "Clinical" || note.type === "Admin")
    && (note.status === "Completed" || note.status === "Draft");
}

async function clientNotes(zanda: ZandaResources, clientId: number) {
  const result = await zanda.notes.list({ clientId });
  if (result.type === "failed") return null;
  const notes: ClientNote[] = [];
  for (const note of result.records) {
    if (!note.id || note.clientId !== clientId) return null;
    if (!supported(note)) continue;
    const { id, number, name, type, status, date, appointmentId, author } = note;
    notes.push({ id, number, name, type, status, date, appointmentId, author });
  }
  // Undated notes go last, keeping Zanda's creation order.
  return notes.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

async function readNote(zanda: ZandaResources, clientId: number, noteId: number): Promise<Result<{ note: SessionNote }>> {
  const result = await zanda.notes.get(noteId);
  if (result.type === "failed") return result;
  const note = result.record;
  if (note.id !== noteId || note.clientId !== clientId) return zandaFailure("rejected");
  if (!supported(note)) return zandaFailure("invalid_response");
  const { name, author, status } = note;
  const sections = note.sections.flatMap(section => {
    if (confidentialityDiscussed.test(section.label ?? "")) return [];
    const fields = section.fields.filter(field => !confidentialityDiscussed.test(field.label ?? ""));
    return fields.length ? [{ label: section.label, fields }] : [];
  });
  return { type: "loaded", note: { name, author, status, sections } };
}

/** Withhold the list if an invoice cannot be attributed to this client or valued. */
async function unpaidInvoices(zanda: ZandaResources, clientId: number) {
  const result = await zanda.invoices.unpaidForClient({ clientId });
  if (result.type === "failed") return null;
  const invoices = new Map<number, ClientInvoice>();
  for (const invoice of result.records) {
    const { id, totals, localStart, issued, number, due, emailed, appointmentId } = invoice;
    if (!id || invoice.clientId !== clientId) return null;
    if (!invoice.active || invoices.has(id)) continue;
    if (!totals || invoice.invalidEmailDate || (invoice.hasAppointment && appointmentId === null)) return null;
    if (totals.balance <= 0) continue;
    invoices.set(id, {
      number, date: appointmentId === null ? issued : localStart?.slice(0, 10) ?? null,
      due, balance: totals.balance, emailed, appointmentId,
      ...(invoice.invalidDueDate && { invalidDueDate: true }),
    });
  }
  return [...invoices.values()].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
}

export async function loadClientFile(zanda: ZandaResources, request: ClientFileRequest): Promise<Result<ClientFileResponse>> {
  const booking = await verifiedBooking(zanda, request);
  if (booking.type === "failed") return booking;
  const { appointmentId, clientId } = request;
  const [profile, sessions, notes, unpaid] = await Promise.all([
    zanda.profiles.get(clientId),
    clientSessions(zanda, clientId),
    clientNotes(zanda, clientId),
    unpaidInvoices(zanda, clientId),
  ]);

  const { date } = booking.record.fields;
  // A note entered after the session still belongs to it. Unlinked undated notes need manual selection.
  const target = notes && (clinicalNotesByBooking(notes).get(appointmentId)
    ?? notes.find(note => note.type === "Clinical" && note.date !== null && note.date <= date));
  let opening: ClientFile["opening"] = null;
  if (target) {
    const result = await readNote(zanda, clientId, target.id);
    opening = { noteId: target.id, note: result.type === "loaded" ? result.note : "unavailable" };
  }

  return {
    type: "loaded",
    file: {
      appointmentId, clientId, bookingNote: booking.record.notes,
      profile: profile.type === "loaded" ? toClientProfile(profile.record) : null,
      sessions, notes, opening, unpaid,
    },
  };
}

export async function loadClientNote(zanda: ZandaResources, request: ClientNoteRequest): Promise<Result<ClientNoteResponse>> {
  const { clientId, noteId } = request;
  if (!isZandaId(noteId)) return zandaFailure("rejected");
  const booking = await verifiedBooking(zanda, request);
  if (booking.type === "failed") return booking;
  const result = await readNote(zanda, clientId, noteId);
  return result.type === "failed" ? result : { type: "loaded", note: { id: noteId, ...result.note } };
}
