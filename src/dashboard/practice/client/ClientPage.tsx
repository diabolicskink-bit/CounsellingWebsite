import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, CalendarClock, FileText, History, Receipt, ShieldAlert, UserRound } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { readAppointmentDetail, type AppointmentDetail } from "../../../shared/zanda/appointments";
import { readClientFile, type ClientFile } from "../../../shared/zanda/client";
import { appointmentsApiUrls } from "../../../shared/zanda/api";
import { parseZandaId } from "../../../shared/zanda/validation";
import { formatTime } from "../../format";
import { DashboardShell } from "../../DashboardShell";
import useNow from "../../useNow";
import { clientPath } from "../appointmentFormat";
import { clientReturn } from "../navigation";
import useZandaResource from "../useZandaResource";
import { clientAccount } from "./clientAccount";
import { courseSummary, type CourseSummary } from "./clientCourse";
import { NoteReader, SessionNotePanel } from "./ClientNotes";
import { About, ClientHero } from "./ClientProfile";
import { CatchUp } from "./CatchUp";
import { ClientBilling } from "./ClientBilling";
import { CoursePanel, SessionHistory } from "./SessionHistory";
import "./client.css";

const sections = [
  { key: undefined, label: "Session", icon: CalendarClock },
  { key: "notes", label: "Notes", icon: FileText },
  { key: "history", label: "History", icon: History },
  { key: "billing", label: "Billing", icon: Receipt },
  { key: "profile", label: "Profile", icon: UserRound },
] as const;

/** Section links are shareable within the dashboard. Note selection and searches stay in memory. */
function ClientWorkspace({ booking, file, course, now }: {
  booking: AppointmentDetail; file: ClientFile; course: CourseSummary | null; now: number;
}) {
  const { state } = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const section = sections.find(item => item.key === params.get("view"))?.key;
  const [selectedNote, selectNote] = useState(file.opening?.noteId ?? null);
  const account = clientAccount(booking, file, now);

  function openNote(id: number) {
    selectNote(id);
    navigate(clientPath(booking.id, "notes"), { replace: true, state });
  }

  return <>
    <nav className="client-sections" aria-label="Client file">
      {sections.map(({ key, icon: Icon, label }) => (
        <Link key={label} to={clientPath(booking.id, key)} replace state={state}
          aria-current={key === section ? "page" : undefined}>
          <Icon size={16} /> {label}
          {key === "notes" && file.notes && <span>{file.notes.length}</span>}
          {key === "billing" && !!account.unpaid?.length && <span data-overdue={account.overdue > 0}>{account.unpaid.length}</span>}
        </Link>
      ))}
    </nav>
    {!section && <div className="client-session-view">
      <div className="client-summary">
        <CatchUp booking={booking} file={file} course={course} account={account} now={now} onOpenNote={openNote} />
        <CoursePanel booking={booking} sessions={file.sessions} course={course} now={now} />
      </div>
      <SessionNotePanel booking={booking} file={file} onOpenNote={openNote} />
    </div>}
    {section === "notes" && <NoteReader booking={booking} file={file} selected={selectedNote} onSelect={selectNote} />}
    {section === "history" && <SessionHistory booking={booking} file={file} course={course} now={now} onOpenNote={openNote} />}
    {section === "billing" && <ClientBilling booking={booking} account={account} />}
    {section === "profile" && <About booking={booking} client={booking.clients[0]} profile={file.profile} />}
  </>;
}

function ClientView({ booking, refreshOnLoad }: { booking: AppointmentDetail; refreshOnLoad: boolean }) {
  const client = booking.clients[0] ?? null;
  const clientId = client?.id ?? null;
  const read = useCallback((body: unknown) => clientId ? readClientFile(body, booking.id, clientId) : undefined,
    [booking.id, clientId]);
  const { data: file, status, explanation, retry } = useZandaResource(
    clientId ? appointmentsApiUrls.client({ appointmentId: booking.id, clientId }) : null, read, { refreshOnLoad },
  );
  const now = useNow();
  const course = file?.sessions ? courseSummary(file.sessions, booking, now) : null;
  return <>
    <ClientHero booking={booking} client={client} profile={file?.profile ?? null}
      sessionNumber={course?.number ?? null} now={now} />
    {client?.alert && (
      <section className="client-alert"><ShieldAlert size={21} /><div><h2>Client alert</h2><p>{client.alert}</p></div></section>
    )}
    {!clientId ? (
      <p className="client-message">A linked client profile is needed to load their sessions and notes.</p>
    ) : status === "loading" ? (
      <p className="client-message">Loading sessions, notes and billing…</p>
    ) : !file ? (
      <div className="client-message">Couldn’t load the client’s history. {explanation}
        <button type="button" onClick={retry}>Try again</button>
      </div>
    ) : (
      <ClientWorkspace booking={booking} file={file} course={course} now={now} />
    )}
  </>;
}

function LoadedTime() {
  const [loadedAt] = useState(() => new Date().toISOString());
  return <span className="client-loaded">Loaded {formatTime(loadedAt)} Perth time</span>;
}

/** One client, opened at one of their bookings, given by `session`. */
export default function ClientPage() {
  const { state } = useLocation();
  const back = clientReturn(state);
  const [params] = useSearchParams();
  const sessions = params.getAll("session");
  const id = sessions.length === 1 ? parseZandaId(sessions[0]) : null;
  const view = params.get("view");
  const readDetail = useCallback((body: unknown) => readAppointmentDetail(body, id), [id]);
  const { data: booking, explanation, retry, status, refreshed } = useZandaResource(
    id === null ? null : appointmentsApiUrls.appointment({ appointmentId: id }), readDetail,
  );
  // Switching bookings or sections changes only the query, which the app's scroll reset ignores.
  useEffect(() => { window.scrollTo(0, 0); }, [id, view]);

  return (
    <DashboardShell title="Client" status={status} onRefresh={id === null ? undefined : retry}>
      <div className="client-page">
        <div className="client-tools">
          <Link to={back.to}><ArrowLeft size={16} /> {back.label}</Link>
          {booking && <LoadedTime key={booking.id} />}
        </div>
        {id === null && <p className="client-message">This link doesn’t identify a booking.</p>}
        {status === "loading" && <p className="client-message">Loading booking…</p>}
        {id !== null && status === "error" && (
          <div className="client-message">Couldn’t load this booking from Zanda. {explanation}
            <button type="button" onClick={retry}>Try again</button>
          </div>
        )}
        {booking && <ClientView key={booking.id} booking={booking} refreshOnLoad={refreshed} />}
      </div>
    </DashboardShell>
  );
}
