import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Eye, EyeOff, ShieldAlert } from "lucide-react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { readAppointmentDetail, type AppointmentDetail } from "../../../shared/zanda/appointments";
import { readClientFile } from "../../../shared/zanda/client";
import { appointmentsApiUrls } from "../../../shared/zanda/api";
import { parseZandaId } from "../../../shared/zanda/validation";
import { privateRoutePaths } from "../../../app/routes";
import { formatTime } from "../../format";
import { DashboardShell } from "../../DashboardShell";
import useNow from "../../useNow";
import { billingPath, invoiceFilter } from "../billing/invoiceFilters";
import { clientAccount } from "./clientAccount";
import { courseSummary } from "./clientCourse";
import { NoteReader } from "./ClientNotes";
import { About, ClientHero } from "./ClientProfile";
import { CatchUp } from "./CatchUp";
import { ClientBilling } from "./ClientBilling";
import { SessionHistory } from "./SessionHistory";
import useZandaResource from "../useZandaResource";
import "./client.css";

/** Hiding keeps the loaded file in memory, so showing it again needs no new Zanda reads. */
function ClientView({ booking, hidden, refreshOnLoad }: {
  booking: AppointmentDetail; hidden: boolean; refreshOnLoad: boolean;
}) {
  const client = booking.clients[0] ?? null;
  const clientId = client?.id ?? null;
  const read = useCallback((body: unknown) => clientId ? readClientFile(body, booking.id, clientId) : undefined,
    [booking.id, clientId]);
  const { data: file, status, explanation, retry } = useZandaResource(
    clientId ? appointmentsApiUrls.client({ appointmentId: booking.id, clientId }) : null, read, { refreshOnLoad },
  );
  const now = useNow();
  // Undefined until the owner picks a note: until then the reader follows the file's opening note.
  const [chosen, setChosen] = useState<number>();
  const notesPanel = useRef<HTMLElement>(null);
  const openNote = useCallback((noteId: number) => {
    setChosen(noteId);
    notesPanel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  if (hidden) return <div className="client-message"><EyeOff size={20} /> Client details hidden</div>;

  const account = clientAccount(booking, file, now);
  const course = file?.sessions ? courseSummary(file.sessions, booking, now) : null;
  return (
    <>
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
        <div className="client-columns">
          <div className="client-main">
            <CatchUp booking={booking} file={file} course={course} account={account} now={now} onOpenNote={openNote} />
            <NoteReader booking={booking} file={file} selected={chosen ?? file.opening?.noteId ?? null}
              onSelect={setChosen} panelRef={notesPanel} />
          </div>
          <div className="client-side">
            <SessionHistory booking={booking} sessions={file.sessions} course={course} notes={file.notes} now={now}
              onOpenNote={openNote} />
            <About booking={booking} client={client} profile={file.profile} />
            <ClientBilling booking={booking} account={account} />
          </div>
        </div>
      )}
    </>
  );
}

function LoadedTime() {
  const [loadedAt] = useState(() => new Date().toISOString());
  return <span className="client-loaded">Loaded {formatTime(loadedAt)} Perth time</span>;
}

/** Where the back link returns, chosen by the `from` state of the link that opened the page. */
const backLinks = [
  { from: "overview", label: "Overview", path: privateRoutePaths.overview },
  { from: "clients", label: "Clients", path: privateRoutePaths.clients },
  { from: "billing", label: "Billing", path: privateRoutePaths.billing },
] as const;

/** One client, opened at one of their bookings, given by `session`. */
export default function ClientPage() {
  const { state } = useLocation();
  const back = backLinks.find(link => link.from === state?.from) ?? backLinks[0];
  const [params] = useSearchParams();
  const sessions = params.getAll("session");
  const id = sessions.length === 1 ? parseZandaId(sessions[0]) : null;
  const readDetail = useCallback((body: unknown) => readAppointmentDetail(body, id), [id]);
  const { data: booking, explanation, retry, status, refreshed } = useZandaResource(
    id === null ? null : appointmentsApiUrls.appointment({ appointmentId: id }), readDetail,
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
    <DashboardShell title="Client" status={status} onRefresh={id === null ? undefined : retry}>
      <div className="client-page">
        <div className="client-tools">
          <Link to={back.from === "billing" ? billingPath(invoiceFilter(state.filter)) : back.path}>
            <ArrowLeft size={16} /> {back.label}
          </Link>
          {booking && <LoadedTime key={booking.id} />}
          {booking && (
            <button type="button" onClick={() => setHidden(!hidden)}>
              {hidden ? <><Eye size={16} /> Show details</> : <><EyeOff size={16} /> Hide details <kbd>Esc</kbd></>}
            </button>
          )}
        </div>
        {id === null && <p className="client-message">This link doesn’t identify a booking.</p>}
        {status === "loading" && <p className="client-message">Loading booking…</p>}
        {id !== null && status === "error" && (
          <p className="client-message">Couldn’t load this booking from Zanda. {explanation}</p>
        )}
        {booking && <ClientView key={booking.id} booking={booking} hidden={hidden} refreshOnLoad={refreshed} />}
      </div>
    </DashboardShell>
  );
}
