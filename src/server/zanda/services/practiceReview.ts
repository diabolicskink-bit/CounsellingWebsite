import { getPerthDateKey } from "../../../shared/dates.ts";
import type { ReviewIssue, ReviewNoteTarget, ReviewResponse } from "../../../shared/zanda/appointments.ts";
import { excludedFromFollowUp } from "../../../shared/zanda/currentContinuity.ts";
import {
  awaitingOutcomeStates, reviewDaysAhead, reviewDaysBack, reviewMinimumMinutes, sessionTimes, withdrawnAttendanceStates,
} from "../../../shared/zanda/session.ts";
import type { Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Note } from "../endpoints/notes.ts";
import type { Result } from "../errors.ts";
import { resolveLinked, toClientSummary } from "./agenda.ts";

const dayMs = 86_400_000;

function clinicalNotesByAppointment(notes: Note[]) {
  const byAppointment = new Map<number, Note[]>();
  for (const note of notes) {
    const id = note.appointmentId;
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
  const matches = drafts.filter(note => note.clientId === clientId);
  return { clientNumber, noteNumber: matches.length === 1 ? matches[0].number : null };
}

/** A failed notes read disables only the checks for missing or draft notes. */
function reviewBookings(bookings: Appointment[], notes: Note[] | null, now: number) {
  const byAppointment = notes && clinicalNotesByAppointment(notes);
  const clientBookings = bookings.filter(booking => !booking.personal);
  const attendance = { completed: 0, minutes: 0, noShow: 0, lateCancellation: 0, cancelled: 0 };
  const sessions: { id: number; booking: Appointment; issues: ReviewIssue[]; drafts: Note[] | null }[] = [];
  const latest = new Map<number, Appointment>();
  const booked = new Set<number>();

  for (const booking of clientBookings) {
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
      if (byAppointment) {
        const clinical = byAppointment.get(booking.id) ?? [];
        if (!clinical.some(note => note.status === "Completed")) {
          drafts = clinical.filter(note => note.status === "Draft");
          issues.push(drafts.length ? "draft" : "note");
        }
      }
      if (booking.invoiceIds?.length === 0) issues.push("invoice");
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
export async function loadPracticeReview(zanda: ZandaResources): Promise<Result<ReviewResponse>> {
  const now = Date.now();
  const today = getPerthDateKey(new Date(now));
  const since = getPerthDateKey(new Date(now - reviewDaysBack * dayMs));
  const until = getPerthDateKey(new Date(now + reviewDaysAhead * dayMs));
  const [appointments, notes] = await Promise.all([
    zanda.appointments.list({ since, until }),
    zanda.notes.list({ since, until: today, type: "Clinical" }),
  ]);
  if (appointments.type === "failed") return appointments;

  const { sessions, unbooked, attendance } = reviewBookings(
    appointments.records, notes.type === "loaded" ? notes.records : null, now,
  );
  const profiles = await zanda.profiles.getMany([
    ...sessions.flatMap(({ booking }) => booking.clientIds), ...unbooked.map(({ clientId }) => clientId),
  ]);

  return {
    type: "loaded",
    review: {
      since,
      until,
      notesChecked: notes.type === "loaded",
      sessions: sessions.map(({ id, booking, issues, drafts }) => {
        const [clientId] = booking.clientIds;
        const clientNumber = booking.clientIds.length === 1 && clientId ? profiles.get(clientId)?.clientNumber : null;
        return {
          id, ...booking.fields, issues,
          clients: resolveLinked(booking.clientIds, profiles, toClientSummary),
          noteTarget: noteTargetFor(clientId, clientNumber ?? null, drafts),
        };
      }),
      uncheckedStatuses: unbooked.filter(({ clientId }) => !profiles.has(clientId)).length,
      unbooked: unbooked.flatMap(({ clientId, booking }) => {
        const profile = profiles.get(clientId);
        if (!profile || excludedFromFollowUp(profile.status)) return [];
        return [{ client: toClientSummary(profile), last: { id: booking.id, ...booking.fields } }];
      }),
      attendance,
    },
  };
}
