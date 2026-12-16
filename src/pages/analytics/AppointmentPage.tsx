import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Bell, CalendarDays, Clock3, Eye, EyeOff, MapPin, ShieldAlert, UserRound } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  appointmentsApiPath,
  parseZandaId,
  readAppointmentBriefing,
  readAppointmentDetail,
  type AppointmentClientDetail,
  type AppointmentDetail,
} from "../../contracts/appointmentContract";
import { privateRoutePaths } from "../../data/routes";
import useDocumentMetadata from "../../hooks/useDocumentMetadata";
import { formatDate, formatTime } from "./analyticsFormatters";
import { AnalyticsShell } from "./AnalyticsShell";
import { Attendance, Billing, ClientContact, Forms, PreviousSession } from "./BriefingSections";
import { appointmentTiming, sessionTimes } from "./briefingTime";
import useZandaResource, { explainZandaFailure } from "./useZandaResource";
import "./appointmentBriefing.css";

function SessionTime({ booking }: { booking: AppointmentDetail }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const { minutes, overnight } = sessionTimes(booking);
  return (
    <div className="brief-time">
      <span><Clock3 size={15} /> {appointmentTiming(booking, now)}</span>
      <strong>{booking.startAt}–{booking.endAt}{overnight && <small> +1 day</small>}</strong>
      <span>Perth time · {minutes} min</span>
    </div>
  );
}

function SessionHeader({ booking, client }: { booking: AppointmentDetail; client: AppointmentClientDetail | null }) {
  const { group, recurring, flag, practitioner, location, reminder, attendanceState } = booking;
  const profile = [
    client?.pronouns, client && client.age !== null && `Age ${client.age}`, client?.clientType, client?.status,
  ].filter(Boolean);
  return (
    <header className="brief-hero">
      <div className="brief-who">
        <div className="brief-date"><CalendarDays size={16} /> {formatDate(booking.date)}</div>
        <h1>{client?.name ?? group ?? (booking.clients.length ? "Name unavailable" : "No client linked")}</h1>
        {profile.length > 0 && <p>{profile.join(" · ")}</p>}
        <div className="brief-tags">
          <span className="brief-status" data-state={attendanceState}>{attendanceState}</span>
          {flag && <span>{flag}</span>}
          {group && client?.name && <span>{group}</span>}
          {recurring && <span>Recurring</span>}
        </div>
      </div>
      <SessionTime booking={booking} />
      <div className="brief-logistics">
        <span><MapPin size={16} /> {location ?? "Location unavailable"}</span>
        <span><UserRound size={16} /> {practitioner ?? "Practitioner unavailable"}</span>
        <span><Bell size={16} /> {reminder === null ? "Reminder status unavailable" : reminder ? "Reminder scheduled" : "No reminder scheduled"}</span>
      </div>
    </header>
  );
}

function Briefing({ booking, hidden }: { booking: AppointmentDetail; hidden: boolean }) {
  const [index, setIndex] = useState(0);
  const client = booking.clients[index] ?? null;
  const clientId = client?.id;
  const read = useCallback((body: unknown) => clientId ? readAppointmentBriefing(body, booking.id, clientId) : undefined,
    [booking.id, clientId]);
  const { data, status, failure, retry } = useZandaResource(
    clientId ? `${appointmentsApiPath}?id=${booking.id}&brief=${clientId}` : null, read,
  );
  if (hidden) return <div className="brief-message"><EyeOff size={20} /> Briefing hidden</div>;

  return (
    <>
      {booking.clients.length > 1 && (
        <label className="brief-context">Briefing for
          <select value={index} onChange={event => setIndex(Number(event.target.value))}>
            {booking.clients.map((person, i) => (
              <option key={i} value={i}>{i + 1}. {person?.name ?? "Name unavailable"}</option>
            ))}
          </select>
        </label>
      )}
      <SessionHeader booking={booking} client={client} />
      {client?.alert && (
        <section className="brief-alert"><ShieldAlert size={21} /><div><h2>Client alert</h2><p>{client.alert}</p></div></section>
      )}
      {data?.bookingNote && <section className="brief-booking"><h2>Booking note</h2><p>{data.bookingNote}</p></section>}
      <div className="brief-columns" key={index}>
        <div className="brief-stack">
          {!clientId ? (
            <p className="brief-message">A linked client profile is needed to load session history.</p>
          ) : status === "loading" ? (
            <p className="brief-message">Loading previous session, forms and follow-up bookings…</p>
          ) : !data ? (
            <div className="brief-message">Couldn’t load the client briefing. {explainZandaFailure(failure)}
              <button type="button" onClick={retry}>Try again</button>
            </div>
          ) : (
            <>
              <PreviousSession history={data.history} date={booking.date} />
              <Attendance briefing={data} date={booking.date} />
            </>
          )}
        </div>
        <div className="brief-stack">
          {client && <ClientContact client={client} booking={booking} />}
          <Billing invoices={booking.invoices} overdue={data?.otherOverdue} group={booking.clients.length > 1} />
          {data && <Forms forms={data.forms} />}
        </div>
      </div>
    </>
  );
}

function LoadedTime() {
  const [loadedAt] = useState(() => new Date().toISOString());
  return <span className="brief-loaded">Booking loaded at {formatTime(loadedAt)} Perth time</span>;
}

export default function AppointmentPage() {
  useDocumentMetadata("Session briefing | Vive", "Private session briefing.", "noindex, nofollow");
  const [params] = useSearchParams();
  const ids = params.getAll("id");
  const id = ids.length === 1 ? parseZandaId(ids[0]) : null;
  const readDetail = useCallback((body: unknown) => readAppointmentDetail(body, id), [id]);
  const { data: booking, failure, retry, status } = useZandaResource(
    id === null ? null : `${appointmentsApiPath}?id=${id}`, readDetail,
  );
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    function hide(event: KeyboardEvent) {
      if (event.key === "Escape") setHidden(true);
    }
    window.addEventListener("keydown", hide);
    return () => window.removeEventListener("keydown", hide);
  }, []);

  return (
    <AnalyticsShell detailTitle="Session briefing" status={status} onRefresh={id === null ? undefined : retry}>
      <div className="brief">
        <div className="brief-tools">
          <Link to={privateRoutePaths.analyticsOverview}><ArrowLeft size={16} /> Overview</Link>
          <strong>Session briefing</strong>
          {booking && <LoadedTime key={booking.id} />}
          {booking && <button type="button" onClick={() => setHidden(!hidden)}>
            {hidden ? <><Eye size={16} /> Show details</> : <><EyeOff size={16} /> Hide details <kbd>Esc</kbd></>}
          </button>}
        </div>
        {id === null && <p className="brief-message">This link doesn’t identify an appointment.</p>}
        {status === "loading" && <p className="brief-message">Loading appointment…</p>}
        {id !== null && status === "error" && (
          <p className="brief-message">Couldn’t load this appointment from Zanda. {explainZandaFailure(failure)}</p>
        )}
        {booking && <Briefing key={booking.id} booking={booking} hidden={hidden} />}
      </div>
    </AnalyticsShell>
  );
}
