import { ChevronLeft, ChevronRight, ExternalLink, FileText } from "lucide-react";
import { Fragment, useCallback, useState, type Ref } from "react";
import { zandaNotesUrl, type AppointmentDetail } from "../../contracts/appointmentContract";
import {
  readClientNote,
  referenceSession,
  type ClientFile,
  type ClientNote,
  type SessionNote,
} from "../../contracts/clientContract";
import { appointmentsApiUrls } from "../../contracts/zandaContract";
import { formatDate } from "./analyticsFormatters";
import { formatNoteSections } from "./briefingNote";
import { daysBetween } from "./clientCourse";
import useZandaResource from "./useZandaResource";

function NoteText({ note }: { note: SessionNote }) {
  const [original, setOriginal] = useState(false);
  const sections = formatNoteSections(note.sections);
  const hasInferredBreaks = sections.some(section => section.fields.some(field => field.paragraphs));

  return (
    <div className="client-note-text">
      {hasInferredBreaks && (
        <button type="button" className="client-text-button" onClick={() => setOriginal(!original)}>
          {original ? "Show formatted text" : "Show original text"}
        </button>
      )}
      {!sections.length && <p className="client-muted">This note has no readable text.</p>}
      {sections.map((section, i) => (
        <div className="client-note-section" key={i}>
          {section.label && <h3>{section.label}</h3>}
          {section.fields.map((field, j) => (
            <div key={j}>
              {field.label && field.label !== section.label && <h4>{field.label}</h4>}
              {original || !field.paragraphs ? <p>{field.text}</p> : field.paragraphs.map((paragraph, index) => (
                <Fragment key={index}>
                  {paragraph.heading && <h4 className="client-note-subheading">{paragraph.heading}</h4>}
                  <p>{paragraph.text}</p>
                </Fragment>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Uses the note read with the file when there is one, otherwise reads it now. */
function NoteBody({ booking, clientId, noteId, preloaded }: {
  booking: AppointmentDetail; clientId: number; noteId: number; preloaded: SessionNote | "unavailable" | undefined;
}) {
  const ready = preloaded && preloaded !== "unavailable" ? preloaded : null;
  const read = useCallback((body: unknown) => readClientNote(body, noteId), [noteId]);
  const { data, status, explanation, retry } = useZandaResource(
    ready ? null : appointmentsApiUrls.note(booking.id, clientId, noteId), read,
  );
  const note = ready ?? data;
  if (note) return <NoteText note={note} />;
  if (status === "loading") return <p className="client-muted">Loading note…</p>;
  return (
    <div className="client-inline-error">Couldn’t load this note. {explanation}
      <button type="button" onClick={retry}>Try again</button>
    </div>
  );
}

function noteOption(note: ClientNote) {
  return [note.date ? formatDate(note.date, true) : "Undated", note.name, note.type === "Admin" && "Admin",
    note.status === "Draft" && "Draft"].filter(Boolean).join(" · ");
}

/** Where the note sits relative to the booking this page was opened at. */
function noteContext(note: ClientNote, file: ClientFile, booking: AppointmentDetail) {
  if (note.appointmentId === booking.id) return "This session";
  const session = file.sessions?.find(({ id }) => id === note.appointmentId);
  if (!session) return note.appointmentId ? "Session not in the client’s bookings" : "Not linked to a session";
  const days = daysBetween(session.date, booking.date);
  const distance = days === 0 ? "same day" : `${Math.abs(days)} ${Math.abs(days) === 1 ? "day" : "days"} ${days > 0 ? "before" : "after"}`;
  return `Session ${formatDate(session.date, true)} · ${session.startAt} · ${distance}`;
}

/**
 * Every note for the client, newest first, read one at a time. Opens on the last completed
 * session's note, or this session's once it is completed.
 */
export function NoteReader({ booking, file, selected, onSelect, panelRef }: {
  booking: AppointmentDetail;
  file: ClientFile;
  selected: number | null;
  onSelect: (noteId: number) => void;
  panelRef: Ref<HTMLElement>;
}) {
  const { notes, sessions, opening, profile, clientId } = file;
  const index = notes ? notes.findIndex(note => note.id === selected) : -1;
  const current = notes && index >= 0 ? notes[index] : null;
  const reference = sessions && referenceSession(sessions, booking);
  const clientNumber = profile?.clientNumber ?? null;

  return (
    <section className="client-panel client-notes" ref={panelRef}>
      <div className="client-panel-head">
        <h2><FileText /> Notes</h2>
        {notes && notes.length > 0 && (
          <div className="client-note-nav">
            <button type="button" title="Older note" aria-label="Older note" disabled={index === notes.length - 1}
              onClick={() => onSelect(notes[index + 1].id)}><ChevronLeft size={16} /></button>
            <select value={current?.id ?? ""} onChange={event => onSelect(Number(event.target.value))}>
              {!current && <option value="">Choose a note ({notes.length})</option>}
              {notes.map(note => <option key={note.id} value={note.id}>{noteOption(note)}</option>)}
            </select>
            <button type="button" title="Newer note" aria-label="Newer note" disabled={index <= 0}
              onClick={() => onSelect(notes[index - 1].id)}><ChevronRight size={16} /></button>
          </div>
        )}
      </div>

      {!notes ? <p className="client-muted">Notes unavailable.</p>
        : !current ? (
          <p className="client-muted">
            {!notes.length ? "No notes recorded for this client yet."
              : reference ? `No clinical note is linked to the session on ${formatDate(reference.date, true)}. Choose another note above.`
              : "Choose a note above."}
          </p>
        ) : (
          <article className="client-note">
            <header>
              <h3>{current.name}</h3>
              <p>
                {noteContext(current, file, booking)}
                {current.author && ` · By ${current.author}`}
              </p>
              <div className="client-chips">
                {current.type === "Admin" && <span>Admin note</span>}
                <span className="client-status" data-state={current.status}>{current.status}</span>
                {clientNumber && (
                  <a href={zandaNotesUrl({ clientNumber, noteNumber: current.number })} target="_blank" rel="noopener noreferrer">
                    Zanda <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </header>
            <NoteBody key={current.id} booking={booking} clientId={clientId} noteId={current.id}
              preloaded={opening?.noteId === current.id ? opening.note : undefined} />
          </article>
        )}
    </section>
  );
}
