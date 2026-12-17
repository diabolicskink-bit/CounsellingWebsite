import { useState } from "react";
import { CalendarDays, ChevronRight, Coffee, Flag, MapPin, Timer } from "lucide-react";
import { Link } from "react-router-dom";
import type { PersonalAppointment } from "../../shared/zanda/appointments";
import { overviewDaysAhead } from "../../shared/zanda/session";
import type { LoadStatus } from "../DashboardShell";
import { formatDate, formatTime, parseDateKey, shiftDateKey, formatDayLabel, plural, weekdayFormat } from "../format";
import { bookingName, clientPath, formatMinutes } from "../practice/appointmentFormat";
import { clientSessionTime } from "../practice/sessionTime";
import type { ZandaResource } from "../practice/useZandaResource";
import { agendaDay, dayEntries, type SessionSlot } from "./overviewSchedule";

function AppointmentRow({ slot }: { slot: SessionSlot }) {
  const client = slot.clients[0];
  const zone = client?.timeZone && client.timeZone !== "Australia/Perth" ? client.timeZone : null;
  const fields = [client?.clientType, zone, zone && clientSessionTime(slot, zone)].filter(Boolean);
  const details = (
    <>
      <span className="overview-time">
        <strong>{slot.startAt}</strong>
        <span>{slot.endAt}{slot.overnight && " +1"}</span>
      </span>
      <span className="overview-client">
        <strong>{bookingName(slot)}</strong>
        {fields.length > 0 && <small>{fields.join(" · ")}</small>}
        {(slot.flag || slot.location) && <span className="overview-tags">
          {slot.flag && <span><Flag size={12} /> {slot.flag}</span>}
          {slot.location && slot.location !== slot.flag && <span><MapPin size={13} /> {slot.location}</span>}
        </span>}
      </span>
      {slot.label && (
        <span className="overview-state" data-state={slot.unrecorded ? "unrecorded" : slot.attendanceState}
          title={slot.unrecorded ? `Still ${slot.attendanceState} in Zanda` : undefined}>
          {slot.label}
        </span>
      )}
      {slot.id && <ChevronRight className="overview-arrow" size={17} />}
    </>
  );
  return (
    <li data-current={slot.current} data-past={slot.past}>
      {slot.id ? <Link className="overview-row" to={clientPath(slot.id)}>{details}</Link>
        : <div className="overview-row">{details}</div>}
    </li>
  );
}

function PersonalRow({ slot, now }: { slot: PersonalAppointment; now: number }) {
  const end = formatTime(new Date(slot.finish).toISOString());
  return (
    <li data-current={slot.start <= now && now < slot.finish} data-past={slot.finish <= now}>
      <div className="overview-row">
        <span className="overview-time">
          <strong>{formatTime(new Date(slot.start).toISOString())}</strong>
          <span>{end === "00:00" ? "24:00" : end}</span>
        </span>
        <span className="overview-client"><strong>{slot.title ?? "Personal appointment"}</strong></span>
        {slot.title && <span className="overview-state">Personal</span>}
      </div>
    </li>
  );
}

type AgendaProps = {
  slots: SessionSlot[];
  personal: ZandaResource<PersonalAppointment[]>;
  clientStatus: LoadStatus;
  today: string;
  now: number;
};

/** Today and the next seven days. A day opens on its own; All days lists every booked day. */
export function Agenda({ slots, personal, clientStatus, today, now }: AgendaProps) {
  const [selection, setSelection] = useState<string>();
  const blocks = personal.data ?? [];
  const complete = clientStatus === "ready" && personal.status === "ready";
  const days = Array.from({ length: overviewDaysAhead + 1 }, (_, index) =>
    agendaDay(shiftDateKey(today, index), slots, blocks));
  const count = slots.length + blocks.length;
  const minutes = days.reduce((total, day) => total + day.minutes, 0);
  const busiest = Math.max(1, ...days.map(day => day.minutes));
  const selected = selection === "all" && !count ? today : selection ?? days.find(day => day.bookings.length)?.date ?? today;
  const visible = days.filter(day => selected === "all" ? day.bookings.length > 0 : day.date === selected);
  const empty = complete ? "Nothing booked for this day." : "No appointments to show yet.";

  return (
    <section className="overview-card overview-agenda">
      <div className="overview-card-head">
        <h2><CalendarDays size={19} /> Schedule</h2>
        <span>{plural(count, "booking")} · {formatMinutes(minutes)}</span>
        <button type="button" aria-pressed={selected === "all"} disabled={!count}
          onClick={() => setSelection(selected === "all" ? undefined : "all")}>All days</button>
      </div>
      {personal.status === "loading" && <p className="overview-note">Loading personal appointments…</p>}
      {personal.status === "error" && (
        <p className="overview-note">
          Personal appointments unavailable. {personal.explanation}{" "}
          <button className="overview-link-button" type="button" onClick={personal.retry}>Try again</button>
        </p>
      )}
      {clientStatus !== "ready" && (
        <p className="overview-note">{clientStatus === "loading" ? "Loading client sessions…" : "Client sessions unavailable."}</p>
      )}
      <div className="overview-days" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map(({ date, bookings, minutes }) => (
          <button key={date} type="button" aria-pressed={selected === date} onClick={() => setSelection(date)}
            title={`${formatDate(date)} · ${bookings.length ? `${plural(bookings.length, "booking")}, ${formatMinutes(minutes)}` : empty}`}>
            <span>{date === today ? "Today" : weekdayFormat.format(parseDateKey(date))}</span>
            <strong>{Number(date.slice(-2))}</strong>
            <span className="overview-meter"><i style={{ width: `${100 * minutes / busiest}%` }} /></span>
            <small>{bookings.length || "–"}</small>
          </button>
        ))}
      </div>
      {visible.map(({ date, bookings, minutes }) => (
        <div key={date}>
          <div className="overview-day-heading">
            <h3>{date === today ? `Today · ${formatDayLabel(date)}` : formatDayLabel(date)}</h3>
            {bookings.length > 0 && <span><Timer size={14} /> {formatMinutes(minutes)}</span>}
          </div>
          {bookings.length ? (
            <ul>
              {dayEntries(bookings, complete).map((entry, index) => {
                if (entry.kind === "personal") return <PersonalRow key={`personal-${index}`} slot={entry.slot} now={now} />;
                if (entry.kind === "session") return <AppointmentRow key={entry.slot.id ?? `missing-${index}`} slot={entry.slot} />;
                return <li key={`free-${index}`} className="overview-free-time"><Coffee size={14} /> {formatMinutes(entry.minutes)} free</li>;
              })}
            </ul>
          ) : <p className="overview-empty">{empty}</p>}
        </div>
      ))}
    </section>
  );
}
