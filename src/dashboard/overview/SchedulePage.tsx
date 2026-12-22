import { AlertTriangle, CalendarRange, ChevronLeft, ChevronRight, UsersRound } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { getPerthDateKey, shiftDateKey } from "../../shared/dates";
import { scheduleBounds, scheduleWeek } from "../../shared/zanda/appointments";
import { reviewDaysAhead, reviewDaysBack } from "../../shared/zanda/session";
import { DashboardShell } from "../DashboardShell";
import { formatDate, formatShortDate, parseDateKey, plural, weekdayFormat } from "../format";
import { formatMinutes } from "../practice/appointmentFormat";
import { clientsPath } from "../practice/clients/rosterFilters";
import { schedulePath } from "../practice/navigation";
import useNow from "../useNow";
import { CalendarNotice, DayAgenda, useSchedule } from "./OverviewAgenda";
import { agendaDay } from "./overviewSchedule";
import "./overview.css";

export default function SchedulePage() {
  const now = useNow();
  const today = getPerthDateKey(new Date(now));
  const [params, setParams] = useSearchParams();
  const { first, last } = scheduleBounds(today);
  const start = scheduleWeek(params.get("start"), today)?.since ?? today;
  const end = shiftDateKey(start, 6);
  const calendar = useSchedule(now, start);
  const { appointments, personal, slots, complete } = calendar;
  const loading = appointments.status === "loading" || personal.status === "loading";
  const days = Array.from({ length: 7 }, (_, i) => agendaDay(shiftDateKey(start, i), slots, personal.data ?? []));
  const selected = days.find(day => day.date === params.get("day"));
  const conflicts = days.filter(day => day.overlaps.size > 0);
  const busiest = Math.max(1, ...days.map(day => day.minutes));
  const minutes = days.reduce((total, day) => total + day.minutes, 0);
  const previous = shiftDateKey(start, -7);
  const next = shiftDateKey(start, 7);

  return <DashboardShell title="Schedule" status={loading ? "loading" : complete ? "ready" : "error"}
    onRefresh={() => { appointments.retry(); personal.retry(); }}>
    <div className="overview schedule-page">
      <header className="overview-heading">
        <div>
          <p className="dashboard-kicker">Perth time</p>
          <h1 className="dashboard-title">Schedule</h1>
          <p className="overview-summary">Client sessions and personal appointments</p>
        </div>
        <Link className="overview-head-link" to={clientsPath("diary")}><UsersRound size={16} /> Six-week caseload <ChevronRight size={16} /></Link>
      </header>
      <section className="overview-card overview-agenda">
        <div className="overview-card-head">
          <h2><CalendarRange size={19} /> {formatShortDate(start)} – {formatDate(end, true)}</h2>
          <div className="schedule-controls">
            <button type="button" disabled={start === first} aria-label="Previous week"
              onClick={() => setParams({ start: previous < first ? first : previous })}><ChevronLeft size={16} /></button>
            <button type="button" onClick={() => setParams({})}>Today onwards</button>
            <button type="button" disabled={start === last} aria-label="Next week"
              onClick={() => setParams({ start: next > last ? last : next })}><ChevronRight size={16} /></button>
          </div>
        </div>
        <CalendarNotice {...calendar} />
        <div className="overview-days">
          <button type="button" aria-pressed={!selected} onClick={() => setParams({ start })}>
            <span>Week</span><strong>{complete ? slots.length + (personal.data?.length ?? 0) : "–"}</strong>
            <small>bookings</small>
          </button>
          {days.map(({ date, bookings, minutes, overlaps }) =>
            <button key={date} type="button" aria-pressed={selected?.date === date}
              onClick={() => setParams({ start, day: date })} title={`${formatDate(date)} · ${formatMinutes(minutes)}`}>
              <span>{date === today ? "Today" : weekdayFormat.format(parseDateKey(date))}</span>
              <strong>{Number(date.slice(-2))}</strong>
              <span className="overview-meter"><i style={{ width: `${100 * minutes / busiest}%` }} /></span>
              <small>{bookings.length || "–"} {overlaps.size > 0 && <AlertTriangle size={12} />}</small>
            </button>)}
        </div>
        {complete && <p className="overview-note">
          {plural(slots.length, "client booking")} · {plural(personal.data?.length ?? 0, "personal booking")} · {formatMinutes(minutes)} booked this week
        </p>}
        {conflicts.length > 0 && <div className="schedule-conflicts">
          <AlertTriangle size={16} /> Overlapping bookings
          {conflicts.map(day => <Link key={day.date} to={schedulePath(start, day.date)}>{formatShortDate(day.date)}</Link>)}
        </div>}
        {(selected ? [selected] : days).map(day =>
          <DayAgenda key={day.date} day={day} today={today} now={now} complete={complete}
            origin={{ from: "schedule", start, day: selected?.date }} />)}
      </section>
      <p className="overview-footnote">Browse {reviewDaysBack / 7} weeks back and {reviewDaysAhead / 7} weeks ahead.
        Overlapping time counts once. Overnight bookings appear on both days. Gaps of 30 minutes or more appear between bookings when both calendars are available.</p>
    </div>
  </DashboardShell>;
}
