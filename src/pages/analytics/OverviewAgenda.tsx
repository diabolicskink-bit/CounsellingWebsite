import { useState } from "react";
import { CalendarDays, ChevronRight, Coffee, Flag, MapPin, Timer } from "lucide-react";
import { Link } from "react-router-dom";
import { overviewDaysAhead } from "../../contracts/appointmentContract";
import { formatDate, parseDateKey, shiftDateKey } from "./analyticsFormatters";
import { clientSessionTime } from "./briefingTime";
import { bookingName, briefingPath, formatDayLabel, formatMinutes, plural, weekdayFormat } from "./overviewFormat";
import { bookedMinutes, dayEntries, type SessionSlot } from "./overviewSchedule";

function AppointmentRow({ slot, hidden }: { slot: SessionSlot; hidden: boolean }) {
  const details = (
    <>
      <span className="overview-time">
        <strong>{slot.startAt}</strong>
        <span>{slot.endAt}{slot.overnight && " +1"}</span>
      </span>
      <span className="overview-client">
        <strong>{bookingName(slot, hidden)}</strong>
        {!hidden && slot.clients.map((client, index) => {
          if (!client) return null;
          const zone = client.timeZone;
          const local = zone && zone !== "Australia/Perth" ? clientSessionTime(slot, zone) : null;
          const fields = [slot.group || slot.clients.length > 1 ? client.name : null, client.clientType, local && zone, local].filter(Boolean);
          return fields.length > 0 && <small key={index}>{fields.join(" · ")}</small>;
        })}
        {!hidden && (slot.flag || slot.location) && <span className="overview-tags">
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
      {slot.id ? <Link className="overview-row" to={briefingPath(slot.id)}>{details}</Link>
        : <div className="overview-row">{details}</div>}
    </li>
  );
}

type AgendaProps = { slots: SessionSlot[]; today: string; hidden: boolean };

/** Today and the next seven days. A day opens on its own; All days lists every booked day. */
export function Agenda({ slots, today, hidden }: AgendaProps) {
  const [selection, setSelection] = useState<string>();
  const days = Array.from({ length: overviewDaysAhead + 1 }, (_, index) => {
    const date = shiftDateKey(today, index);
    const bookings = slots.filter(slot => slot.date === date);
    return { date, bookings, minutes: bookedMinutes(bookings) };
  });
  const busiest = Math.max(1, ...days.map(day => day.minutes));
  const selected = selection === "all" && !slots.length ? today : selection ?? slots[0]?.date ?? today;
  const visible = days.filter(day => selected === "all" ? day.bookings.length > 0 : day.date === selected);

  return (
    <section className="overview-card overview-agenda">
      <div className="overview-card-head">
        <h2><CalendarDays size={19} /> Schedule</h2>
        <span>{plural(slots.length, "booking")} · {formatMinutes(bookedMinutes(slots))}</span>
        <button type="button" aria-pressed={selected === "all"} disabled={!slots.length}
          onClick={() => setSelection(selected === "all" ? undefined : "all")}>All days</button>
      </div>
      <div className="overview-days" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map(({ date, bookings, minutes }) => (
          <button key={date} type="button" aria-pressed={selected === date} onClick={() => setSelection(date)}
            title={`${formatDate(date)} · ${bookings.length ? `${plural(bookings.length, "booking")}, ${formatMinutes(minutes)}` : "Nothing booked"}`}>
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
              {dayEntries(bookings).map((entry, index) => entry.kind === "session"
                ? <AppointmentRow key={entry.slot.id ?? `missing-${index}`} slot={entry.slot} hidden={hidden} />
                : <li key={`free-${index}`} className="overview-free-time"><Coffee size={14} /> {formatMinutes(entry.minutes)} free</li>)}
            </ul>
          ) : <p className="overview-empty">Nothing booked for this day.</p>}
        </div>
      ))}
    </section>
  );
}
