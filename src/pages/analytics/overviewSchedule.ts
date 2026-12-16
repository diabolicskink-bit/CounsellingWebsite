import type { UpcomingAppointment } from "../../contracts/appointmentContract.ts";
import { sessionTimes } from "./briefingTime.ts";

function sessionSlot(booking: UpcomingAppointment, now: number) {
  const times = sessionTimes(booking);
  const state = booking.attendanceState;
  const past = times.finish <= now;
  const closed = state === "Completed" || state === "No Show";
  const current = !past && !closed && times.start <= now;

  return { ...booking, ...times, current, past, closed };
}

export type SessionSlot = ReturnType<typeof sessionSlot>;

/** The API orders appointments by start time, including earlier sessions today. */
export function overviewSchedule(appointments: UpcomingAppointment[], now: number) {
  const slots = appointments.map(booking => sessionSlot(booking, now));
  return {
    slots,
    focus: slots.find(slot => !slot.past && !slot.closed),
  };
}
