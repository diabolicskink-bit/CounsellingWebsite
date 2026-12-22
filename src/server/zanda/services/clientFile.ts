import {
  clinicalNotesByBooking, type ClientFile, type ClientFileRequest, type ClientFileResponse, type ClientInvoice,
  type ClientNote, type ClientNoteRequest, type ClientNoteResponse, type ClientProfile, type ClientSession, type SessionNote,
} from "../../../shared/zanda/client.ts";
import { isZandaId } from "../../../shared/zanda/validation.ts";
import type { Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Invoice } from "../endpoints/invoices.ts";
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

function clientHistory(bookings: Appointment[], clientId: number, invoices: Map<number, Invoice> | null) {
  const sessions: ClientSession[] = [];
  const links = new Map<number, Set<number | null>>();
  // An absent entry means unlinked. Null marks an ambiguous or unreadable booking.
  const bookingByInvoice = new Map<number, number | null>();
  for (const { id, personal, fields, location, reason, clientIds, invoiceIds } of bookings) {
    if (personal) continue;
    if (!id || !clientIds.includes(clientId)) return null;
    sessions.push({ id, ...fields, location, reason, invoices: null });
    if (!invoices || !invoiceIds) continue;
    const ids = new Set(invoiceIds);
    links.set(id, ids);
    for (const invoiceId of ids) {
      if (invoiceId !== null) bookingByInvoice.set(invoiceId, bookingByInvoice.has(invoiceId) ? null : id);
    }
  }
  if (!invoices) return { sessions, bookingByInvoice };

  // An invoice can supply the only link, or disambiguate an ID shared by two bookings.
  for (const [id, invoice] of invoices) {
    if (!invoice.hasAppointment) continue;
    const { appointmentId } = invoice;
    bookingByInvoice.set(id, appointmentId);
    if (!appointmentId) continue;
    const ids = links.get(appointmentId) ?? new Set<number | null>();
    ids.add(id);
    links.set(appointmentId, ids);
  }
  for (const session of sessions) {
    const ids = links.get(session.id);
    if (!ids) continue;
    session.invoices = [];
    for (const id of ids) {
      const invoice = id === null ? undefined : invoices.get(id);
      if (invoice && !invoice.active) continue;
      session.invoices.push(id !== null && bookingByInvoice.get(id) === session.id && invoice
        ? { number: invoice.number, totals: invoice.totals } : null);
    }
  }
  return { sessions, bookingByInvoice };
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

/** Verify client ownership before exposing any invoice in History or Billing. */
async function clientInvoices(zanda: ZandaResources, clientId: number) {
  const result = await zanda.invoices.forClient({ clientId });
  if (result.type === "failed") return null;
  const invoices = new Map<number, Invoice>();
  for (const invoice of result.records) {
    if (!invoice.id || invoice.clientId !== clientId) return null;
    if (!invoices.has(invoice.id)) invoices.set(invoice.id, invoice);
  }
  return invoices;
}

function unpaidInvoices(invoices: Map<number, Invoice> | null, bookingByInvoice?: Map<number, number | null>) {
  if (!invoices) return null;
  const unpaid: ClientInvoice[] = [];
  for (const [id, invoice] of invoices) {
    if (!invoice.active) continue;
    const { totals, localStart, issued, number, due, emailed } = invoice;
    if (!totals) return null;
    if (totals.balance <= 0) continue;
    const linked = bookingByInvoice?.get(id);
    if (invoice.invalidEmailDate || linked === null || (invoice.hasAppointment && !invoice.appointmentId)) return null;
    const appointmentId = invoice.appointmentId ?? linked ?? null;
    unpaid.push({
      number, date: appointmentId === null ? issued : localStart?.slice(0, 10) ?? null,
      due, balance: totals.balance, emailed, appointmentId,
      ...(invoice.invalidDueDate && { invalidDueDate: true }),
    });
  }
  return unpaid.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
}

export async function loadClientFile(zanda: ZandaResources, request: ClientFileRequest): Promise<Result<ClientFileResponse>> {
  const booking = await verifiedBooking(zanda, request);
  if (booking.type === "failed") return booking;
  const { appointmentId, clientId } = request;
  const [profile, bookings, notes, invoices] = await Promise.all([
    zanda.profiles.get(clientId),
    zanda.appointments.list({ clientId }),
    clientNotes(zanda, clientId),
    clientInvoices(zanda, clientId),
  ]);
  const history = bookings.type === "loaded" ? clientHistory(bookings.records, clientId, invoices) : null;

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
      sessions: history?.sessions ?? null, notes, opening,
      unpaid: unpaidInvoices(invoices, history?.bookingByInvoice),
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
