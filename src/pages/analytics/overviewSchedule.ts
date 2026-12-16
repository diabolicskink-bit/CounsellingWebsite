import {
  concludedAttendanceStates,
  sessionTimes,
  type UpcomingAppointment,
} from "../../contracts/appointmentContract.ts";

function sessionSlot(booking: UpcomingAppointment, now: number) {
  const times = sessionTimes(booking);
  const past = times.finish <= now;
  const closed = concludedAttendanceStates.has(booking.attendanceState);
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
