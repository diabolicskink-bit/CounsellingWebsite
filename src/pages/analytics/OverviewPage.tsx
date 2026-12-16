import { useEffect, useState } from "react";
import {
  ArrowRight, Braces, CalendarDays, CheckCheck, ChevronRight, Clock3, Eye, EyeOff,
  Flag, ListChecks, MapPin, Receipt, Timer,
} from "lucide-react";
import { Link } from "react-router-dom";
import { getPerthDateKey } from "../../contracts/analyticsContract";
import { appointmentsApiPath, overviewDaysAhead, readUpcomingAppointments } from "../../contracts/appointmentContract";
import { readOutstanding, type OutstandingSummary } from "../../contracts/billingContract";
import { privateRoutePaths } from "../../data/routes";
import useDocumentMetadata from "../../hooks/useDocumentMetadata";
import { formatDate, formatTime, parseDateKey, shiftDateKey } from "./analyticsFormatters";
import { AnalyticsShell } from "./AnalyticsShell";
import { appointmentTiming, clientSessionTime } from "./briefingTime";
import { overviewSchedule, type SessionSlot } from "./overviewSchedule";
import useZandaResource, { explainZandaFailure } from "./useZandaResource";
import "./overview.css";

const weekday = new Intl.DateTimeFormat("en-AU", { weekday: "short", timeZone: "UTC" });
const dayLabel = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
const currency = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });

function dayName(date: string, today: string) {
  if (date === today) return "Today";
  if (date === shiftDateKey(today, 1)) return "Tomorrow";
  return dayLabel.format(parseDateKey(date));
}

function duration(slots: SessionSlot[]) {
  const minutes = slots.reduce((sum, slot) => sum + slot.minutes, 0);
  if (minutes < 60) return `${minutes} min`;
  return [`${Math.floor(minutes / 60)}h`, minutes % 60 && `${minutes % 60}m`].filter(Boolean).join(" ");
}

function sessionName(slot: SessionSlot, hidden: boolean) {
  if (hidden) return "Private appointment";
  return slot.group ?? (slot.clients.map(client => client?.name ?? "Name unavailable").join(", ") || "No client linked");
}

function briefingPath(id: number) {
  return `${privateRoutePaths.analyticsAppointment}?id=${id}`;
}

type ScheduleContext = { today: string; hidden: boolean };

function NextSession({ slot, today, now, hidden }: ScheduleContext & { slot?: SessionSlot; now: number }) {
  return (
    <section className="overview-focus">
      {slot ? (
        <>
          <div className="overview-eyebrow">
            <span className="overview-dot" />
            {slot.current ? "Scheduled now" : "Up next"}
            <span className="overview-countdown">{appointmentTiming(slot, now)}</span>
          </div>
          <h2>{sessionName(slot, hidden)}</h2>
          <p>{dayName(slot.date, today)} · {slot.startAt}–{slot.endAt}{slot.overnight && " (+1 day)"} · {slot.minutes} min</p>
          {!hidden && slot.location && <p className="overview-place"><MapPin size={14} /> {slot.location}</p>}
          {slot.id && <Link to={briefingPath(slot.id)}>Open briefing <ArrowRight size={16} /></Link>}
        </>
      ) : (
        <>
          <div className="overview-eyebrow"><CheckCheck size={18} /> Schedule</div>
          <h2>No upcoming sessions</h2>
          <p>Nothing else scheduled through {dayLabel.format(parseDateKey(shiftDateKey(today, overviewDaysAhead)))}.</p>
        </>
      )}
    </section>
  );
}

function Balance({ summary, loading }: { summary?: OutstandingSummary; loading: boolean }) {
  return (
    <Link className="overview-balance" to={privateRoutePaths.analyticsBilling}>
      <h2><Receipt size={20} /> Billing status <ArrowRight size={19} /></h2>
      {summary ? (
        <>
          <p>{summary.incomplete ? "Partial balance" : "Outstanding"} · Past appointments</p>
          <strong>{currency.format(summary.balance / 100)}</strong>
          <div>
            <span>{summary.count} unpaid</span>
            <span data-late={summary.overdue > 0}>{summary.overdue} overdue</span>
          </div>
          {summary.incomplete && <small>Open billing for a full review.</small>}
        </>
      ) : <p>{loading ? "Checking balances…" : "Balance unavailable. Open billing to retry."}</p>}
      <span className="overview-billing-link">Review unpaid and unsent invoices <ChevronRight size={16} /></span>
    </Link>
  );
}

function Checks({ slots, today, hidden }: ScheduleContext & { slots: SessionSlot[] }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <aside className="overview-checks">
      <h2><ListChecks size={21} /> To check <span>{slots.length}</span></h2>
      <p>Attendance today and reminders or confirmations in the next 48 hours.</p>
      {!slots.length && <div className="overview-clear"><CheckCheck size={18} /> Nothing to check</div>}
      {slots.slice(0, expanded ? slots.length : 4).map((slot, index) => {
        const label = (
          <>
            <span>
              <small>{slot.check}</small>
              <strong>{sessionName(slot, hidden)}</strong>
              <span>{dayName(slot.date, today)} · {slot.startAt} · {slot.attendanceState}</span>
            </span>
            {slot.id && <ChevronRight size={17} />}
          </>
        );
        return slot.id
          ? <Link className="overview-check" to={briefingPath(slot.id)} key={slot.id}>{label}</Link>
          : <div className="overview-check" key={`missing-${index}`}>{label}</div>;
      })}
      {slots.length > 4 && <button type="button" onClick={() => setExpanded(!expanded)}>
        {expanded ? "Show fewer" : `Show all ${slots.length}`}
      </button>}
    </aside>
  );
}

function AppointmentRow({ slot, hidden, raw }: { slot: SessionSlot; hidden: boolean; raw: boolean }) {
  const details = (
    <>
      <span className="overview-time">
        <strong>{slot.startAt}</strong>
        <span>{slot.endAt}{slot.overnight && " +1"}</span>
      </span>
      <span className="overview-client">
        <strong>{sessionName(slot, hidden)}</strong>
        {!hidden && slot.clients.map((client, index) => {
          if (!client) return null;
          const zone = client.timeZone;
          const local = zone && zone !== "Australia/Perth" ? clientSessionTime(slot, zone) : null;
          const fields = [slot.group || slot.clients.length > 1 ? client.name : null, client.clientType, zone, local].filter(Boolean);
          return fields.length > 0 && <small key={index}>{fields.join(" · ")}</small>;
        })}
        {!hidden && (slot.flag || slot.location) && <span className="overview-tags">
          {slot.flag && <span><Flag size={12} /> {slot.flag}</span>}
          {slot.location && slot.location !== slot.flag && <span><MapPin size={13} /> {slot.location}</span>}
        </span>}
      </span>
      <span className="overview-state" data-state={slot.attendanceState}>{slot.attendanceState}</span>
      {slot.id && <ChevronRight className="overview-arrow" size={17} />}
    </>
  );
  return (
    <li data-current={slot.current} data-past={slot.past}>
      {slot.id ? <Link className="overview-row" to={briefingPath(slot.id)}>{details}</Link>
        : <div className="overview-row">{details}</div>}
      {raw && !hidden && slot.raw && <pre>{JSON.stringify(slot.raw, null, 2)}</pre>}
    </li>
  );
}

type AgendaProps = ScheduleContext & {
  slots: SessionSlot[];
  raw: boolean;
  selection?: string;
  setSelection: (day?: string) => void;
};

function Agenda({ slots, today, hidden, raw, selection, setSelection }: AgendaProps) {
  const days = Array.from({ length: overviewDaysAhead + 1 }, (_, index) => {
    const date = shiftDateKey(today, index);
    return { date, bookings: slots.filter(slot => slot.date === date) };
  });
  const busiest = Math.max(1, ...days.map(day => day.bookings.length));
  const selected = selection === "all" && !slots.length ? today : selection ?? slots[0]?.date ?? today;
  const visible = days.filter(day => selected === "all" ? day.bookings.length > 0 : day.date === selected);
  return (
    <section className="overview-agenda">
      <div className="overview-agenda-head">
        <h2><CalendarDays size={20} /> Schedule</h2>
        <span>{slots.length} {slots.length === 1 ? "booking" : "bookings"} · {duration(slots)}</span>
        <button type="button" aria-pressed={selected === "all"} disabled={!slots.length}
          onClick={() => setSelection(selected === "all" ? undefined : "all")}>All days</button>
      </div>
      <div className="overview-days" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map(({ date, bookings }) => (
          <button key={date} type="button" aria-pressed={selected === date} onClick={() => setSelection(date)}
            title={`${formatDate(date)} · ${duration(bookings)}`}>
            <span>{date === today ? "Today" : weekday.format(parseDateKey(date))}</span>
            <strong>{Number(date.slice(-2))}</strong>
            <span className="overview-meter"><i style={{ width: `${100 * bookings.length / busiest}%` }} /></span>
            <small>{bookings.length || "–"}</small>
          </button>
        ))}
      </div>
      {visible.map(({ date, bookings }) => (
        <div key={date}>
          <div className="overview-day-heading">
            <h3>{dayLabel.format(parseDateKey(date))}</h3>
            {bookings.length > 0 && <span><Timer size={14} /> {duration(bookings)}</span>}
          </div>
          {bookings.length ? (
            <ul>
              {bookings.map((slot, index) =>
                <AppointmentRow key={slot.id ?? `missing-${index}`} slot={slot} hidden={hidden} raw={raw} />)}
            </ul>
          ) : <p className="overview-free">No appointments scheduled for this day.</p>}
        </div>
      ))}
    </section>
  );
}

function PracticeOverview({ now, today, hidden, setHidden }: ScheduleContext & { now: number; setHidden: (hide: boolean) => void }) {
  const [showRaw, setShowRaw] = useState(false);
  const [selection, setSelection] = useState<string>();
  const { data: appointments, failure, retry, replaceData, status } = useZandaResource(
    showRaw ? `${appointmentsApiPath}?raw=1` : appointmentsApiPath, readUpcomingAppointments,
  );
  const billing = useZandaResource(`${appointmentsApiPath}?outstanding=1`, readOutstanding);
  const { slots, focus, checks } = overviewSchedule(appointments ?? [], now);

  function hideRaw() {
    if (appointments) {
      // Discard sensitive fields locally without repeating the profile lookups.
      replaceData(appointmentsApiPath, appointments.map(({ raw, ...summary }) => summary));
    }
    setShowRaw(false);
  }

  return (
    <AnalyticsShell detailTitle="Overview" status={status} onRefresh={() => { retry(); billing.retry(); }}>
      <div className="overview">
        <div className="overview-heading">
          <div>
            <p>{formatDate(today)} <span><Clock3 size={14} /> {formatTime(new Date(now).toISOString())} Perth</span></p>
            <h1>Overview</h1>
          </div>
          <button type="button" onClick={() => {
            if (showRaw) hideRaw();
            setHidden(!hidden);
          }}>
            {hidden ? <><Eye size={16} /> Show names</> : <><EyeOff size={16} /> Hide names</>}
          </button>
        </div>
        {appointments ? <NextSession slot={focus} today={today} now={now} hidden={hidden} /> : (
          <div className="overview-message">
            {status === "loading" ? "Loading your schedule…" : <>
              <p>Couldn’t load appointments from Zanda. {explainZandaFailure(failure)}</p>
              <button type="button" onClick={retry}>Try again</button>
            </>}
          </div>
        )}
        <Balance summary={billing.data} loading={billing.status === "loading"} />
        {appointments && (
          <>
            <Agenda slots={slots} today={today} hidden={hidden} raw={showRaw} selection={selection} setSelection={setSelection} />
            <Checks slots={checks} today={today} hidden={hidden} />
          </>
        )}
        {!hidden && <button className="overview-raw" type="button" disabled={status === "loading"}
          onClick={showRaw ? hideRaw : () => setShowRaw(true)}>
          <Braces size={15} /> {showRaw ? "Hide" : "Show"} raw JSON
        </button>}
      </div>
    </AnalyticsShell>
  );
}

export default function OverviewPage() {
  useDocumentMetadata("Overview | Vive Analytics", "Private overview for Vive Counselling.", "noindex, nofollow");
  const [now, setNow] = useState(Date.now);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const today = getPerthDateKey(new Date(now));
  return <PracticeOverview key={today} now={now} today={today} hidden={hidden} setHidden={setHidden} />;
}
