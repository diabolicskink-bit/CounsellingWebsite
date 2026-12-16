import { getPerthDateKey } from "../../contracts/analyticsContract.ts";
import {
  awaitingOutcomeStates,
  parseZandaId,
  reviewDaysAhead,
  reviewDaysBack,
  reviewMinimumMinutes,
  sessionTimes,
  withdrawnAttendanceStates,
  type AppointmentSchedule,
  type PracticeReview,
  type ReviewIssue,
} from "../../contracts/appointmentContract.ts";
import { clientIdsOf, toClientSummary } from "./appointments.ts";
import type { AppointmentRow } from "./contracts.ts";
import { isRecord, linkedId, linkedIds, readSchedule, text, type ZandaRecord } from "./records.ts";
import type { ZandaFailure, ZandaTransport } from "./transport.ts";

const dayMs = 86_400_000;

type ReviewBooking = {
  id: number | null;
  /** Local start with seconds, for ordering. */
  start: string;
  schedule: AppointmentSchedule;
  clientIds: (number | null)[];
  /** Null when Zanda did not report the booking's invoices. */
  invoiceIds: (number | null)[] | null;
  /** A group's own booking. Each participant also has a booking, which carries attendance and billing. */
  group: boolean;
  /** For a group booking, the participants' bookings. */
  participantIds: number[];
};

type ReviewNote = { appointmentId: number | null; status: string };

function isGroupBooking(record: ZandaRecord) {
  return text(record.clientCapacity) === "Group Appointment" || isRecord(record.group) || record.attendanceState === "Group";
}

/** Personal time and bookings without a readable schedule are left out. */
function toReviewBooking(record: AppointmentRow): ReviewBooking | null {
  const schedule = readSchedule(record);
  if (!record.isActive || !schedule || text(record.clientCapacity) === "Personal Appointment") return null;
  const group = isGroupBooking(record);
  const participants = group && Array.isArray(record.clients) ? record.clients : [];
  return {
    id: parseZandaId(record.id),
    start: schedule.start,
    schedule: schedule.fields,
    clientIds: clientIdsOf(record),
    invoiceIds: linkedIds(record.invoices),
    group,
    participantIds: participants.map(client => isRecord(client) ? linkedId(client.appointment) : null)
      .filter((id): id is number => id !== null),
  };
}

function toReviewNote(record: ZandaRecord): ReviewNote | null {
  return record.type === "Clinical" ? { appointmentId: linkedId(record.appointment), status: String(record.status) } : null;
}

/**
 * Checks bookings that ended in the review period and finds recent clients with nothing booked.
 * Group sessions are checked through each participant's booking for attendance and invoices; their
 * notes link to the group booking and are not checked. `notes` is null when they could not be read.
 */
function reviewBookings(bookings: readonly ReviewBooking[], notes: readonly ReviewNote[] | null, now: number) {
  const noteStatus = new Map<number, string>();
  for (const { appointmentId, status } of notes ?? []) {
    if (appointmentId !== null && noteStatus.get(appointmentId) !== "Completed") noteStatus.set(appointmentId, status);
  }
  const participants = new Set(bookings.flatMap(booking => booking.participantIds));
  const attendance = { completed: 0, minutes: 0, noShow: 0, lateCancellation: 0, cancelled: 0 };
  const sessions: { id: number; booking: ReviewBooking; issues: ReviewIssue[] }[] = [];
  const latest = new Map<number, ReviewBooking>();
  const booked = new Set<number>();

  for (const booking of bookings) {
    if (booking.group) continue;
    const { attendanceState } = booking.schedule;
    const { finish, minutes } = sessionTimes(booking.schedule);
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
    if (awaitingOutcomeStates.has(attendanceState)) issues.push("outcome");
    if (attendanceState === "Completed" && minutes >= reviewMinimumMinutes) {
      const note = noteStatus.get(booking.id);
      if (notes && !participants.has(booking.id) && note !== "Completed") issues.push(note === "Draft" ? "draft" : "note");
      if (booking.invoiceIds?.length === 0) issues.push("invoice");
    }
    if (issues.length) sessions.push({ id: booking.id, booking, issues });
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
  const dateFrom = `${since}T00:00:00`;
  const dateTo = `${until}T23:59:59`;

  const [appointments, notes] = await Promise.all([
    zanda.listRecords(zanda.endpoints.appointments, { dateFrom, dateTo, isActive: "true", sort: "dateFrom:asc" }),
    zanda.listRecords(zanda.endpoints.recentNotes, { dateFrom, dateTo: `${today}T23:59:59`, type: "Clinical" }),
  ]);
  if (appointments.type === "failed") return appointments;

  const bookings = appointments.records.map(toReviewBooking)
    // Keep only bookings that start inside the period, whatever Zanda's filter matched.
    .filter((booking): booking is ReviewBooking => booking !== null && booking.start >= dateFrom && booking.start <= dateTo)
    .sort((a, b) => a.start.localeCompare(b.start));
  const notesRead = notes.type === "loaded"
    ? notes.records.map(toReviewNote).filter((note): note is ReviewNote => note !== null)
    : null;
  const { sessions, unbooked, attendance } = reviewBookings(bookings, notesRead, now);

  const profiles = await zanda.getLinkedRecords(zanda.endpoints.profile,
    [...sessions.flatMap(({ booking }) => booking.clientIds), ...unbooked.map(({ clientId }) => clientId)],
    toClientSummary);
  const clientOf = (id: number | null) => id === null ? null : profiles.get(id) ?? null;

  return {
    type: "loaded",
    review: {
      since,
      until,
      notesChecked: notesRead !== null,
      sessions: sessions.map(({ id, booking, issues }) => ({
        id,
        ...booking.schedule,
        clients: booking.clientIds.map(clientOf),
        issues,
      })),
      unbooked: unbooked.map(({ clientId, booking }) => ({
        client: clientOf(clientId),
        last: { id: booking.id, ...booking.schedule },
      })),
      attendance,
    },
  };
}
