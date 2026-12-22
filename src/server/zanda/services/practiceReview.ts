import { getPerthDateKey, shiftDateKey } from "../../../shared/dates.ts";
import type { ReviewIssue, ReviewNoteTarget, ReviewResponse, UnverifiedBooking } from "../../../shared/zanda/appointments.ts";
import {
  awaitingOutcomeStates, reviewDaysBack, reviewMinimumMinutes, sessionTimes, withdrawnAttendanceStates,
} from "../../../shared/zanda/session.ts";
import { soleClientId, type Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Note } from "../endpoints/notes.ts";
import type { Result } from "../errors.ts";
import { resolveLinked, toClientSummary } from "./agenda.ts";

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

/** Ended client sessions missing an outcome, note or invoice, newest first. A failed notes read skips the note checks. */
function sessionsToCloseOff(bookings: Appointment[], notes: Note[] | null, now: number) {
  const byAppointment = notes && clinicalNotesByAppointment(notes);
  const sessions: { id: number; booking: Appointment; issues: ReviewIssue[]; drafts: Note[] | null }[] = [];
  const unverified: UnverifiedBooking[] = [];
  for (const booking of bookings) {
    const { date, startAt, attendanceState } = booking.fields;
    const { finish, minutes } = sessionTimes(booking.fields);
    if (booking.personal || finish > now || withdrawnAttendanceStates.has(attendanceState) || attendanceState === "No Show") continue;
    if (booking.id === null || (attendanceState !== "Completed" && !awaitingOutcomeStates.has(attendanceState))) {
      unverified.push({ date, startAt, reason: booking.id === null ? "booking" : "outcome" });
      continue;
    }
    const issues: ReviewIssue[] = [];
    let drafts: Note[] | null = null;
    if (awaitingOutcomeStates.has(attendanceState)) issues.push("outcome");
    if (attendanceState === "Completed" && minutes >= reviewMinimumMinutes) {
      let reason: UnverifiedBooking["reason"] | undefined;
      if (!booking.invoiceIds || booking.invoiceIds.includes(null)) reason = "invoice";
      if (byAppointment) {
        const clinical = byAppointment.get(booking.id) ?? [];
        const clientId = soleClientId(booking);
        if (clinical.some(note => note.status === "Completed" && note.clientId && note.clientId !== clientId)) {
          // A note filed against a different client cannot establish completion for this booking.
          reason = reason ? "links" : "note";
        } else if (!clinical.some(note => note.status === "Completed")) {
          drafts = clinical.filter(note => note.status === "Draft");
          issues.push(drafts.length ? "draft" : "note");
        }
      }
      if (reason) unverified.push({ date, startAt, reason });
      if (booking.invoiceIds?.length === 0) issues.push("invoice");
    }
    if (issues.length) sessions.push({ id: booking.id, booking, issues, drafts });
  }
  sessions.sort((a, b) => b.booking.start.localeCompare(a.booking.start));
  return { sessions, unverified };
}

/**
 * Appointments and clinical notes over the review period, read in parallel. A failed notes read
 * leaves the other checks available. Only clients named in the result are looked up.
 */
export async function loadPracticeReview(zanda: ZandaResources): Promise<Result<ReviewResponse>> {
  const now = Date.now();
  const today = getPerthDateKey(new Date(now));
  const since = shiftDateKey(today, -reviewDaysBack);
  const [appointments, notes] = await Promise.all([
    zanda.appointments.list({ since, until: today }),
    zanda.notes.list({ since, until: today, type: "Clinical" }),
  ]);
  if (appointments.type === "failed") return appointments;

  const { sessions, unverified } = sessionsToCloseOff(appointments.records, notes.type === "loaded" ? notes.records : null, now);
  const profiles = await zanda.profiles.getMany(sessions.flatMap(({ booking }) => booking.clientIds));

  return {
    type: "loaded",
    review: {
      asOf: now,
      since,
      unverified,
      notesChecked: notes.type === "loaded",
      sessions: sessions.map(({ id, booking, issues, drafts }) => {
        const clientId = soleClientId(booking);
        const clientNumber = clientId ? profiles.get(clientId)?.clientNumber : null;
        return {
          id, ...booking.fields, issues,
          clients: resolveLinked(booking.clientIds, profiles, toClientSummary),
          noteTarget: noteTargetFor(clientId, clientNumber ?? null, drafts),
        };
      }),
    },
  };
}
