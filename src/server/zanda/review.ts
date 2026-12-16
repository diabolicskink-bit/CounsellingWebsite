import { getPerthDateKey } from "../../contracts/analyticsContract.ts";
import {
  awaitingOutcomeStates,
  reviewDaysAhead,
  reviewDaysBack,
  reviewMinimumMinutes,
  sessionTimes,
  withdrawnAttendanceStates,
  type PracticeReview,
  type ReviewIssue,
  type ReviewNoteTarget,
} from "../../contracts/appointmentContract.ts";
import { isRecord, parseZandaId } from "../../contracts/zandaContract.ts";
import { listBookings, resolveLinked, toClientSummary, type ScheduledBooking } from "./appointments.ts";
import type { Note, ZandaFailure } from "./contracts.ts";
import { linkedId, linkedIds, text } from "./records.ts";
import type { ZandaTransport } from "./transport.ts";

const dayMs = 86_400_000;

/** A group owns the notes, but each participant has a separate booking for attendance and billing. */
function individualBookings(bookings: ScheduledBooking[]) {
  const participants = new Set<number>();
  const individual: ScheduledBooking[] = [];
  for (const booking of bookings) {
    const { record } = booking;
    const capacity = text(record.clientCapacity);
    if (capacity === "Personal Appointment") continue;
    const group = capacity === "Group Appointment" || isRecord(record.group) || record.attendanceState === "Group";
    if (!group) {
      individual.push(booking);
    } else if (Array.isArray(record.clients)) {
      for (const client of record.clients) {
        const id = isRecord(client) && linkedId(client.appointment);
        if (id) participants.add(id);
      }
    }
  }
  return { individual, participants };
}

function clinicalNotesByAppointment(notes: Note[]) {
  const byAppointment = new Map<number, Note[]>();
  for (const note of notes) {
    const id = linkedId(note.appointment);
    if (note.type !== "Clinical" || !id) continue;
    const existing = byAppointment.get(id);
    if (existing) existing.push(note);
    else byAppointment.set(id, [note]);
  }
  return byAppointment;
}

/** Only deep-link a unique draft for this booking's sole client. Otherwise open their notes list. */
function noteTargetFor(clientId: number | null, clientNumber: number | null, drafts: Note[] | null): ReviewNoteTarget | null {
  if (!clientId || !clientNumber || !drafts) return null;
  const matches = drafts.filter(note => linkedId(note.client) === clientId);
  return { clientNumber, noteNumber: matches.length === 1 ? parseZandaId(matches[0].noteNumber) : null };
}

/** A failed notes read disables only the checks for missing or draft notes. */
function reviewBookings(bookings: ScheduledBooking[], notes: Note[] | null, now: number) {
  const byAppointment = notes && clinicalNotesByAppointment(notes);
  const { individual, participants } = individualBookings(bookings);
  const attendance = { completed: 0, minutes: 0, noShow: 0, lateCancellation: 0, cancelled: 0 };
  const sessions: { id: number; booking: ScheduledBooking; issues: ReviewIssue[]; drafts: Note[] | null }[] = [];
  const latest = new Map<number, ScheduledBooking>();
  const booked = new Set<number>();

  for (const booking of individual) {
    const { attendanceState } = booking.fields;
    const { finish, minutes } = sessionTimes(booking.fields);
    const ended = finish <= now;

    if (ended) {
      if (attendanceState === "Completed") {
        attendance.completed++;
        attendance.minutes += minutes;
      }
      if (attendanceState === "No Show") attendance.noShow++;
      if (attendanceState === "Late Cancellation") attendance.lateCancellation++;
      if (attendanceState === "Cancelled") attendance.cancelled++;
    }
    if (withdrawnAttendanceStates.has(attendanceState)) continue;

    for (const clientId of booking.clientIds) {
      if (clientId === null) continue;
      if (!ended) booked.add(clientId);
      else if ((latest.get(clientId)?.start ?? "") < booking.start) latest.set(clientId, booking);
    }

    if (!ended || booking.id === null) continue;
    const issues: ReviewIssue[] = [];
    let drafts: Note[] | null = null;
    if (awaitingOutcomeStates.has(attendanceState)) issues.push("outcome");
    if (attendanceState === "Completed" && minutes >= reviewMinimumMinutes) {
      if (byAppointment && !participants.has(booking.id)) {
        const clinical = byAppointment.get(booking.id) ?? [];
        if (!clinical.some(note => note.status === "Completed")) {
          drafts = clinical.filter(note => note.status === "Draft");
          issues.push(drafts.length ? "draft" : "note");
        }
      }
      if (linkedIds(booking.record.invoices)?.length === 0) issues.push("invoice");
    }
    if (issues.length) sessions.push({ id: booking.id, booking, issues, drafts });
  }

  const unbooked = [...latest].filter(([clientId]) => !booked.has(clientId))
    .map(([clientId, booking]) => ({ clientId, booking }))
    .sort((a, b) => b.booking.start.localeCompare(a.booking.start));
  sessions.sort((a, b) => b.booking.start.localeCompare(a.booking.start));
  return { sessions, unbooked, attendance };
}

/**
 * One appointments list covers the review period and the weeks ahead. Clinical notes are read in
 * the same period; a failed notes read leaves the other checks available. Only clients named in
 * the result are looked up.
 */
export async function loadPracticeReview(
  zanda: ZandaTransport,
): Promise<{ type: "loaded"; review: PracticeReview } | ZandaFailure> {
  const now = Date.now();
  const today = getPerthDateKey(new Date(now));
  const since = getPerthDateKey(new Date(now - reviewDaysBack * dayMs));
  const until = getPerthDateKey(new Date(now + reviewDaysAhead * dayMs));
  const [appointments, notes] = await Promise.all([
    listBookings(zanda, since, until),
    zanda.listRecords(zanda.endpoints.recentNotes, {
      dateFrom: `${since}T00:00:00`, dateTo: `${today}T23:59:59`, type: "Clinical",
    }),
  ]);
  if (appointments.type === "failed") return appointments;

  const { sessions, unbooked, attendance } = reviewBookings(
    appointments.bookings, notes.type === "loaded" ? notes.records : null, now,
  );
  const profiles = await zanda.getLinkedRecords(zanda.endpoints.profile,
    [...sessions.flatMap(({ booking }) => booking.clientIds), ...unbooked.map(({ clientId }) => clientId)],
    profile => ({ summary: toClientSummary(profile), clientNumber: parseZandaId(profile.clientNumber) }));

  return {
    type: "loaded",
    review: {
      since,
      until,
      notesChecked: notes.type === "loaded",
      sessions: sessions.map(({ id, booking, issues, drafts }) => {
        const clients = resolveLinked(booking.clientIds, profiles);
        const clientNumber = clients.length === 1 ? clients[0]?.clientNumber : null;
        return {
          id, ...booking.fields, issues,
          clients: clients.map(client => client?.summary ?? null),
          noteTarget: noteTargetFor(booking.clientIds[0], clientNumber ?? null, drafts),
        };
      }),
      unbooked: unbooked.map(({ clientId, booking }) => ({
        client: profiles.get(clientId)?.summary ?? null,
        last: { id: booking.id, ...booking.fields },
      })),
      attendance,
    },
  };
}
