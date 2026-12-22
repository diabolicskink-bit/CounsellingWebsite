import { AlertTriangle, CalendarDays, ChevronRight, Coffee, Flag, MapPin, Timer } from "lucide-react";
import { Link } from "react-router-dom";
import { readPersonalAppointments, readUpcomingAppointments, type PersonalAppointment } from "../../shared/zanda/appointments";
import { appointmentsApiUrls } from "../../shared/zanda/api";
import { privateRoutePaths } from "../../app/routes";
import { formatTime, formatDayLabel } from "../format";
import { bookingName, clientPath, formatMinutes } from "../practice/appointmentFormat";
import { clientSessionTime, otherTimeZone } from "../practice/sessionTime";
import useZandaResource from "../practice/useZandaResource";
import { agendaDay, dayEntries, overviewSchedule, type SessionSlot } from "./overviewSchedule";

export function useSchedule(now: number, start?: string) {
  const appointments = useZandaResource(start ? appointmentsApiUrls.week(start) : appointmentsApiUrls.upcoming, readUpcomingAppointments);
  const personal = useZandaResource(start ? appointmentsApiUrls.personalWeek(start) : appointmentsApiUrls.personal, readPersonalAppointments);
  const complete = appointments.status === "ready" && personal.status === "ready";
  return { appointments, personal, complete, ...overviewSchedule(appointments.data ?? [], now) };
}

type Calendar = ReturnType<typeof useSchedule>;
type Day = ReturnType<typeof agendaDay>;
type ScheduleOrigin = { from: "schedule"; start: string; day?: string };

function Time({ slot }: { slot: Pick<PersonalAppointment, "start" | "finish"> }) {
  const end = formatTime(slot.finish);
  return <span className="overview-time">
    <strong>{formatTime(slot.start)}</strong>
    <span>{end === "00:00" ? "24:00" : end}</span>
  </span>;
}

function Overlap() {
  return <span className="agenda-overlap"><AlertTriangle size={13} /> Overlap</span>;
}

function AppointmentRow({ slot, origin, overlap }: { slot: SessionSlot; origin?: ScheduleOrigin; overlap: boolean }) {
  const client = slot.clients[0];
  const zone = otherTimeZone(client);
  const fields = [client?.clientType, zone, zone && clientSessionTime(slot, zone)].filter(Boolean);
  const details = <>
    <Time slot={slot} />
    <span className="overview-client">
      <strong>{bookingName(slot)}</strong>
      {fields.length > 0 && <small>{fields.join(" · ")}</small>}
      <span className="overview-tags">
        {overlap && <Overlap />}
        {slot.overnight && <span>Overnight · {slot.startAt}–{slot.endAt}</span>}
        {slot.flag && <span><Flag size={12} /> {slot.flag}</span>}
        {slot.location && slot.location !== slot.flag && <span><MapPin size={13} /> {slot.location}</span>}
      </span>
    </span>
    {slot.label && <span className="overview-state" data-state={slot.unrecorded ? "unrecorded" : slot.attendanceState}
      title={slot.unrecorded ? `Still ${slot.attendanceState} in Zanda` : undefined}>{slot.label}</span>}
    {slot.id && <ChevronRight className="overview-arrow" size={17} />}
  </>;
  return <li data-current={slot.current} data-past={slot.past}>
    {slot.id ? <Link className="overview-row" to={clientPath(slot.id)} state={origin}>{details}</Link>
      : <div className="overview-row">{details}</div>}
  </li>;
}

function PersonalRow({ slot, now, overlap }: { slot: PersonalAppointment; now: number; overlap: boolean }) {
  return <li data-current={slot.start <= now && now < slot.finish} data-past={slot.finish <= now}>
    <div className="overview-row">
      <Time slot={slot} />
      <span className="overview-client">
        <strong>{slot.title ?? "Personal appointment"}</strong>
        {overlap && <Overlap />}
      </span>
      {slot.title && <span className="overview-state">Personal</span>}
    </div>
  </li>;
}

export function CalendarNotice({ appointments, personal }: Calendar) {
  return <>
    {[{ source: appointments, label: "client sessions" }, { source: personal, label: "personal appointments" }]
      .map(({ source, label }) => source.status === "ready" ? null :
        <p className="overview-note" key={label}>{source.status === "loading" ? `Loading ${label}…` : <>
          Couldn’t load {label}. {source.explanation}{" "}
          <button className="overview-link-button" type="button" onClick={source.retry}>Try again</button>
        </>}</p>)}
  </>;
}

export function DayAgenda({ day, today, now, complete, origin }: {
  day: Day; today: string; now: number; complete: boolean; origin?: ScheduleOrigin;
}) {
  const { date, bookings, minutes, overlaps } = day;
  return <div>
    <div className="overview-day-heading">
      <h3>{date === today && "Today · "}{formatDayLabel(date)}</h3>
      {bookings.length > 0 && <span><Timer size={14} /> {formatMinutes(minutes)}{!complete && " so far"}</span>}
    </div>
    {bookings.length ? <ul>
      {dayEntries(bookings, complete).map((entry, index) => {
        if (entry.kind === "free") return <li key={index} className="overview-free-time">
          <Coffee size={14} /> {formatMinutes(entry.minutes)} between bookings
        </li>;
        const overlap = overlaps.has(entry.slot);
        return entry.kind === "personal"
          ? <PersonalRow key={index} slot={entry.slot} now={now} overlap={overlap} />
          : <AppointmentRow key={index} slot={entry.slot} origin={origin} overlap={overlap} />;
      })}
    </ul> : <p className="overview-empty">{complete ? "Nothing booked for this day." : "Calendar incomplete."}</p>}
  </div>;
}

export function TodayAgenda({ calendar, today, now }: { calendar: Calendar; today: string; now: number }) {
  const day = agendaDay(today, calendar.slots, calendar.personal.data ?? []);
  return <section className="overview-card overview-agenda">
    <div className="overview-card-head">
      <h2><CalendarDays size={19} /> Today’s schedule</h2>
      <Link className="overview-head-link" to={privateRoutePaths.schedule}>Full week <ChevronRight size={14} /></Link>
    </div>
    <CalendarNotice {...calendar} />
    <DayAgenda day={day} today={today} now={now} complete={calendar.complete} />
  </section>;
}
