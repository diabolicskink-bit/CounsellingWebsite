import { getPerthDateKey } from "../../contracts/analyticsContract.ts";
import {
  briefingHistoryLimit,
  isZandaId,
  perthTimestamp,
  withdrawnAttendanceStates,
  type AppointmentBriefing,
  type BriefingForm,
  type SessionNote,
} from "../../contracts/appointmentContract.ts";
import type { Note, Page } from "./contracts.ts";
import type { Endpoint } from "./endpoints.ts";
import { invoiceTotals } from "./invoices.ts";
import { dateOf, isRecord, linkedId, linkedIds, readSchedule, text, toZandaDateTime, type ZandaRecord } from "./records.ts";
import { zandaFailure, type ZandaTransport } from "./transport.ts";

const followUpLimit = 10;
const shownFollowUps = 2;
const shownHistory = 5;
const noteLimit = 10;
const formLimit = 3;
const overdueInvoiceLimit = 100;

/** Keep secondary reads bounded. A failed lookup leaves just that section unavailable. */
async function readPage<T extends ZandaRecord>(
  zanda: ZandaTransport,
  endpoint: Endpoint<Page<T>>,
  pageSize: number,
  filters: Record<string, string>,
) {
  const result = await zanda.getPage(endpoint, pageSize, { filters });
  if (result.type === "failed") return null;
  return { records: result.page.items.map(item => item.data), more: result.page.hasNextPage };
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
  const page = await readPage(zanda, zanda.endpoints.notes, noteLimit, {
    clientId: String(clientId), appointmentId: String(previousId), type: "Clinical", sort: "dateCreated:desc",
  });
  if (!page) return "unavailable";
  if (!page.records.length) return null;

  // Group appointments can return several people's notes. Verify both links again on the detail.
  const matches = (record: Note) => record.type === "Clinical"
    && linkedId(record.client) === clientId && linkedId(record.appointment) === previousId;
  const notes = page.records.filter(matches);
  const selected = notes.find(note => note.status === "Completed") ?? notes.find(note => note.status === "Draft");
  const noteId = linkedId(selected);
  if (!noteId) return "unavailable";

  const result = await zanda.getRecord(zanda.endpoints.note, noteId);
  if (result.type === "failed") return "unavailable";
  const note = result.record;
  if (linkedId(note) !== noteId || !matches(note)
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
  const page = await readPage(zanda, zanda.endpoints.appointments, past ? briefingHistoryLimit : followUpLimit, {
    clientId: String(clientId), isActive: "true",
    ...(past ? { dateTo: boundary, sort: "dateFrom:desc" } : { dateFrom: boundary, sort: "dateFrom:asc" }),
  });
  if (!page) return null;
  const visits = [];
  const seen = new Set<number>();
  for (const record of page.records) {
    const id = linkedId(record);
    const schedule = readSchedule(record);
    // Follow-ups omit withdrawn bookings. History keeps them, unless Zanda removed their time.
    const withdrawn = withdrawnAttendanceStates.has(record.attendanceState);
    if (id === appointmentId || !record.isActive || (withdrawn && (!past || !schedule))) continue;
    if (!id || !schedule || !linkedIds(record.clients)?.includes(clientId)) return null;
    if (seen.has(id) || (past ? schedule.start > boundary : schedule.start < boundary)) continue;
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
    recent: past.slice(0, shownHistory).map(visit => visit.fields),
    previous: last ? { ...last.fields, note: await sessionNote(zanda, clientId, last.id) } : null,
  };
}

async function recentForms(zanda: ZandaTransport, clientId: number) {
  const page = await readPage(zanda, zanda.endpoints.forms, formLimit, { clientId: String(clientId), sort: "activityDate:desc" });
  if (!page) return null;
  const forms: BriefingForm[] = [];
  for (const record of page.records) {
    const name = text(record.name);
    const { status } = record;
    if (linkedId(record.client) !== clientId || !name) return null;
    forms.push({ name, status, date: dateOf(record.activityDate), expiry: dateOf(record.expiryDate) });
  }
  return forms;
}

/** Other overdue invoices for this client. Only complete, verified results are returned. */
async function overdueInvoices(
  zanda: ZandaTransport, clientId: number, appointmentId: number, bookingInvoiceIds: (number | null)[] | null,
) {
  if (!bookingInvoiceIds || bookingInvoiceIds.includes(null)) return null;
  const today = getPerthDateKey();
  const page = await readPage(zanda, zanda.endpoints.invoices, overdueInvoiceLimit, {
    clientId: String(clientId), isActive: "true", isPaid: "false", dueDateTo: `${today}T00:00:00`,
  });
  if (!page || page.more) return null;
  const seen = new Set(bookingInvoiceIds);
  let balance = 0;
  let count = 0;
  for (const invoice of page.records) {
    const id = linkedId(invoice);
    if (!id || linkedId(invoice.providedTo) !== clientId) return null;
    if (seen.has(id) || !invoice.isActive || linkedId(invoice.appointment) === appointmentId) continue;
    seen.add(id);
    const due = dateOf(invoice.invoiceDueDate);
    if (!due) return null;
    if (due >= today) continue;
    const totals = invoiceTotals(invoice);
    if (!totals) return null;
    if (totals.balance > 0) {
      balance += totals.balance;
      count++;
    }
  }
  return { balance, count };
}

export async function loadBriefing(zanda: ZandaTransport, appointmentId: number, clientId: number) {
  // Both IDs become part of request paths or filters.
  if (!isZandaId(appointmentId) || !isZandaId(clientId)) return zandaFailure("rejected");
  const result = await zanda.getRecord(zanda.endpoints.appointment, appointmentId);
  if (result.type === "failed") return result;
  const booking = result.record;
  const schedule = readSchedule(booking);
  if (!schedule || linkedId(booking) !== appointmentId || booking.isActive !== true) return zandaFailure("invalid_response");
  if (!linkedIds(booking.clients)?.includes(clientId)) return zandaFailure("rejected");

  const now = Date.now();
  const start = perthTimestamp(schedule.start);
  // Exclude this slot from both inclusive searches. Future bookings cannot supply a previous note.
  const before = toZandaDateTime(Math.min(start, now) - 1_000);
  const after = toZandaDateTime(Math.max(start + 1_000, now));
  const [past, future, forms, otherOverdue] = await Promise.all([
    history(zanda, clientId, appointmentId, before),
    visits(zanda, clientId, appointmentId, after, "future"),
    recentForms(zanda, clientId),
    overdueInvoices(zanda, clientId, appointmentId, linkedIds(booking.invoices)),
  ]);
  const briefing: AppointmentBriefing = {
    appointmentId, clientId, bookingNote: text(booking.notes), history: past,
    upcoming: future?.slice(0, shownFollowUps).map(visit => visit.fields) ?? null,
    forms, otherOverdue,
  };
  return { type: "loaded" as const, briefing };
}
