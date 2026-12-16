import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Eye, EyeOff, ShieldAlert } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { readAppointmentDetail, type AppointmentDetail } from "../../contracts/appointmentContract";
import { readClientFile } from "../../contracts/clientContract";
import { appointmentsApiUrls, parseZandaId } from "../../contracts/zandaContract";
import { privateRoutePaths } from "../../data/routes";
import useDocumentMetadata from "../../hooks/useDocumentMetadata";
import { formatTime } from "./analyticsFormatters";
import { AnalyticsShell } from "./AnalyticsShell";
import { NoteReader } from "./ClientNotes";
import { About, Billing, CatchUp, ClientHero, Course } from "./ClientSections";
import useZandaResource from "./useZandaResource";
import "./clientPage.css";

/** Hiding keeps the loaded file in memory, so showing it again needs no new Zanda reads. */
function ClientView({ booking, index, hidden }: { booking: AppointmentDetail; index: number; hidden: boolean }) {
  const client = booking.clients[index] ?? null;
  const clientId = client?.id ?? null;
  const read = useCallback((body: unknown) => clientId ? readClientFile(body, booking.id, clientId) : undefined,
    [booking.id, clientId]);
  const { data: file, status, explanation, retry } = useZandaResource(
    clientId ? appointmentsApiUrls.client(booking.id, clientId) : null, read,
  );
  // Undefined until the owner picks a note: until then the reader follows the file's opening note.
  const [chosen, setChosen] = useState<number>();
  const notesPanel = useRef<HTMLElement>(null);
  const openNote = useCallback((noteId: number) => {
    setChosen(noteId);
    notesPanel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  if (hidden) return <div className="client-message"><EyeOff size={20} /> Client details hidden</div>;

  return (
    <>
      <ClientHero booking={booking} client={client} file={file} />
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
            <CatchUp booking={booking} file={file} onOpenNote={openNote} />
            <NoteReader booking={booking} file={file} selected={chosen ?? file.opening?.noteId ?? null}
              onSelect={setChosen} panelRef={notesPanel} />
          </div>
          <div className="client-side">
            <Course booking={booking} sessions={file.sessions} notes={file.notes} onOpenNote={openNote} />
            <About client={client} profile={file.profile} />
            <Billing booking={booking} unpaid={file.unpaid} />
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

/**
 * One client, opened at one of their bookings. `session` is the booking; `client` selects a
 * participant in a group booking and defaults to the first.
 */
export default function ClientPage() {
  useDocumentMetadata("Client | Vive", "Private client page.", "noindex, nofollow");
  const [params, setParams] = useSearchParams();
  const sessions = params.getAll("session");
  const id = sessions.length === 1 ? parseZandaId(sessions[0]) : null;
  const readDetail = useCallback((body: unknown) => readAppointmentDetail(body, id), [id]);
  const { data: booking, explanation, retry, status } = useZandaResource(
    id === null ? null : appointmentsApiUrls.appointment(id), readDetail,
  );
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    function hide(event: KeyboardEvent) {
      if (event.key === "Escape") setHidden(true);
    }
    window.addEventListener("keydown", hide);
    return () => window.removeEventListener("keydown", hide);
  }, []);

  const wanted = parseZandaId(params.get("client"));
  const index = booking ? Math.max(0, booking.clients.findIndex(client => wanted !== null && client?.id === wanted)) : 0;

  return (
    <AnalyticsShell detailTitle="Client" status={status} onRefresh={id === null ? undefined : retry}>
      <div className="client-page">
        <div className="client-tools">
          <Link to={privateRoutePaths.analyticsOverview}><ArrowLeft size={16} /> Overview</Link>
          {booking && booking.clients.length > 1 && (
            <label className="client-picker">Client
              <select value={index} onChange={event => {
                const person = booking.clients[Number(event.target.value)];
                if (person?.id) setParams({ session: String(booking.id), client: String(person.id) }, { replace: true });
              }}>
                {booking.clients.map((person, i) => (
                  <option key={i} value={i} disabled={!person?.id}>{person?.name ?? "Name unavailable"}</option>
                ))}
              </select>
            </label>
          )}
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
        {booking && <ClientView key={`${booking.id}:${index}`} booking={booking} index={index} hidden={hidden} />}
      </div>
    </AnalyticsShell>
  );
}
