import {
  parseZandaId,
  type AppointmentBriefing,
  type BriefingForm,
  type SessionNote,
} from "../../contracts/appointmentContract.ts";
import { cents, dateOf, linkedId, linkedIds, readSchedule, text, toZandaDateTime, withdrawnAttendanceStates } from "./records.ts";
import { isRecord, zandaFailure, type ZandaRecord, type ZandaTransport } from "./transport.ts";

/** Keep secondary reads bounded. A failed lookup leaves just that section unavailable. */
async function readPage(
  zanda: ZandaTransport,
  resource: "appointments" | "notes" | "forms" | "invoices",
  pageSize: number,
  filters: Record<string, string>,
) {
  const result = await zanda.getPage(resource, pageSize, { filters });
  if (result.type === "failed") return null;
  const records: ZandaRecord[] = [];
  for (const item of result.page.items) {
    if (!isRecord(item) || !isRecord(item.data)) return null;
    records.push(item.data);
  }
  return { records, more: result.page.hasNextPage };
}

function noteFieldText(field: ZandaRecord) {
  if (["signature", "drawing", "fileUpload", "information"].includes(String(field.type))) return null;
  const { value } = field;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(", ") || null;
  return text(value);
}

async function sessionNote(
  zanda: ZandaTransport, clientId: number, previousId: number,
): Promise<SessionNote | "unavailable" | null> {
  const page = await readPage(zanda, "notes", 10, {
    clientId: String(clientId), appointmentId: String(previousId), type: "Clinical", sort: "dateCreated:desc",
  });
  if (!page) return "unavailable";
  if (!page.records.length) return null;

  // Group appointments can return several people's notes. Verify both links again on the detail.
  const matches = (record: ZandaRecord) => record.type === "Clinical"
    && linkedId(record.client) === clientId && linkedId(record.appointment) === previousId;
  const notes = page.records.filter(matches);
  const selected = notes.find(note => note.status === "Completed") ?? notes.find(note => note.status === "Draft");
  const noteId = linkedId(selected);
  if (!noteId) return "unavailable";

  const result = await zanda.getRecord("notes", noteId);
  if (result.type === "failed") return "unavailable";
  const note = result.record;
  if (linkedId(note) !== noteId || !matches(note) || !Array.isArray(note.sections)
    || (note.status !== "Completed" && note.status !== "Draft")) return "unavailable";

  const sections: SessionNote["sections"] = [];
  for (const section of note.sections) {
    if (!isRecord(section) || !Array.isArray(section.fields)) return "unavailable";
    const fields = [];
    for (const field of section.fields) {
      if (!isRecord(field)) return "unavailable";
      const value = noteFieldText(field);
      if (value) fields.push({ label: text(field.label), text: value });
    }
    if (fields.length) sections.push({ label: text(section.label), fields });
  }
  return { name: text(note.name) ?? "Clinical note", author: text(note.createdBy), status: note.status, sections };
}

async function visits(
  zanda: ZandaTransport, clientId: number, appointmentId: number, boundary: string, direction: "past" | "future",
) {
  const past = direction === "past";
  const page = await readPage(zanda, "appointments", past ? 25 : 10, {
    clientId: String(clientId), isActive: "true",
    ...(past ? { dateTo: boundary, sort: "dateFrom:desc" } : { dateFrom: boundary, sort: "dateFrom:asc" }),
  });
  if (!page) return null;
  const visits = [];
  const seen = new Set<number>();
  for (const record of page.records) {
    const id = linkedId(record);
    if (id === appointmentId || record.isActive === false) continue;
    const schedule = readSchedule(record);
    if (!id || !schedule || record.isActive !== true || !linkedIds(record.clients)?.includes(clientId)) return null;
    if (seen.has(id) || (past ? schedule.start > boundary : schedule.start < boundary)) continue;
    if (!past && withdrawnAttendanceStates.has(schedule.fields.attendanceState)) continue;
    seen.add(id);
    visits.push({ id, ...schedule });
  }
  if (!past && page.more && !visits.length) return null;
  return visits.sort((a, b) => past ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start));
}

async function history(zanda: ZandaTransport, clientId: number, appointmentId: number, boundary: string) {
  const past = await visits(zanda, clientId, appointmentId, boundary, "past");
  if (!past) return null;
  const last = past.find(visit => visit.fields.attendanceState === "Completed");
  return {
    recent: past.slice(0, 5).map(visit => visit.fields),
    previous: last ? { ...last.fields, note: await sessionNote(zanda, clientId, last.id) } : null,
  };
}

async function recentForms(zanda: ZandaTransport, clientId: number) {
  const page = await readPage(zanda, "forms", 3, { clientId: String(clientId), sort: "activityDate:desc" });
  if (!page) return null;
  const forms: BriefingForm[] = [];
  for (const record of page.records) {
    const name = text(record.name);
    const { status } = record;
    if (linkedId(record.client) !== clientId || !name || (status !== "Draft" && status !== "Completed")) return null;
    forms.push({ name, status, date: dateOf(record.activityDate), expiry: dateOf(record.expiryDate) });
  }
  return forms;
}

async function overdueInvoices(zanda: ZandaTransport, clientId: number, booking: ZandaRecord, today: string) {
  const currentIds = linkedIds(booking.invoices);
  if (!currentIds || currentIds.includes(null)) return null;
  const page = await readPage(zanda, "invoices", 100, {
    clientId: String(clientId), isActive: "true", isPaid: "false", dueDateTo: `${today}T00:00:00`,
  });
  if (!page || page.more) return null;
  const seen = new Set(currentIds);
  let balance = 0;
  let count = 0;
  for (const invoice of page.records) {
    const id = linkedId(invoice);
    if (!id || linkedId(invoice.providedTo) !== clientId) return null;
    if (seen.has(id) || invoice.isActive === false || linkedId(invoice.appointment) === linkedId(booking)) continue;
    seen.add(id);
    const due = dateOf(invoice.invoiceDueDate);
    if (!due) return null;
    if (due >= today) continue;
    const charged = cents(invoice.totalCharges);
    const paid = cents(invoice.totalPayments);
    if (charged === null || paid === null || invoice.isActive !== true) return null;
    if (charged > paid) {
      balance += charged - paid;
      count++;
    }
  }
  return { balance, count };
}

export async function loadBriefing(zanda: ZandaTransport, appointmentId: number, clientId: number) {
  if (!appointmentId || !clientId || parseZandaId(appointmentId) !== appointmentId || parseZandaId(clientId) !== clientId) {
    return zandaFailure("rejected");
  }
  const result = await zanda.getRecord("appointments", appointmentId);
  if (result.type === "failed") return result;
  const booking = result.record;
  const schedule = readSchedule(booking);
  if (!schedule || linkedId(booking) !== appointmentId || booking.isActive !== true) return zandaFailure("invalid_response");
  if (!linkedIds(booking.clients)?.includes(clientId)) return zandaFailure("rejected");

  const now = Date.now();
  const start = Date.parse(`${schedule.start}+08:00`);
  // Exclude this slot from both inclusive searches. Future bookings cannot supply a previous note.
  const before = toZandaDateTime(Math.min(start, now) - 1_000);
  const after = toZandaDateTime(Math.max(start + 1_000, now));
  const [past, future, forms, otherOverdue] = await Promise.all([
    history(zanda, clientId, appointmentId, before),
    visits(zanda, clientId, appointmentId, after, "future"),
    recentForms(zanda, clientId),
    overdueInvoices(zanda, clientId, booking, toZandaDateTime(now).slice(0, 10)),
  ]);
  const briefing: AppointmentBriefing = {
    appointmentId, clientId, bookingNote: text(booking.notes), history: past,
    upcoming: future?.slice(0, 2).map(visit => visit.fields) ?? null,
    forms, otherOverdue,
  };
  return { type: "loaded" as const, briefing };
}
