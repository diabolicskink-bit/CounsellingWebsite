import type { UpcomingAppointment } from "../../contracts/appointmentContract.ts";
import { sessionTimes } from "./briefingTime.ts";

function sessionSlot(booking: UpcomingAppointment, now: number) {
  const times = sessionTimes(booking);
  const { attendanceState: state, reminder } = booking;
  const past = times.finish <= now;
  const closed = state === "Completed" || state === "No Show";
  const current = !past && !closed && times.start <= now;

  let check = null;
  if (past && ["Arrived", "Pending", "Confirmed"].includes(state)) {
    check = "Check attendance";
  } else if (times.start > now && times.start - now <= 48 * 3_600_000) {
    if (state === "Pending") check = "Pending confirmation";
    else if (state === "Confirmed" && reminder === false) check = "No reminder scheduled";
  }
  return { ...booking, ...times, current, past, closed, check };
}

export type SessionSlot = ReturnType<typeof sessionSlot>;

/** The API orders appointments by start time, including earlier sessions today. */
export function overviewSchedule(appointments: UpcomingAppointment[], now: number) {
  const slots = appointments.map(booking => sessionSlot(booking, now));
  return {
    slots,
    focus: slots.find(slot => !slot.past && !slot.closed),
    checks: slots.filter(slot => slot.check),
  };
}
