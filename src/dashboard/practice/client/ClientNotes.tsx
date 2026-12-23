import { ArrowRight, ChevronLeft, ChevronRight, ExternalLink, FileText, Search } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { daysBetween } from "../../../shared/dates";
import { appointmentsApiUrls } from "../../../shared/zanda/api";
import type { AppointmentDetail } from "../../../shared/zanda/appointments";
import { readClientNote, type ClientFile, type ClientNote, type SessionNote } from "../../../shared/zanda/client";
import { formatDate, plural } from "../../format";
import { clientPath } from "../appointmentFormat";
import useZandaResource from "../useZandaResource";
import { zandaNotesUrl } from "../zandaLinks";
import { formatNoteSections, rawNoteText } from "./noteText";

function NoteText({ note }: { note: SessionNote }) {
  const [raw, setRaw] = useState(false);
  const [original, setOriginal] = useState(false);
  const sections = formatNoteSections(note.sections, raw);
  const hasFormatting = sections.some(section => section.fields.some(field => field.blocks));

  return (
    <div className="client-note-text">
      <div className="client-note-tools">
        <button type="button" onClick={() => setRaw(!raw)}>{raw ? "Back to note" : "Show raw text"}</button>
        {hasFormatting && (
          <button type="button" className="client-text-button" onClick={() => setOriginal(!original)}>
            {original ? "Show formatted text" : "Show original text"}
          </button>
        )}
      </div>
      {!sections.length && <p className="client-muted">This note has no readable text.</p>}
      {sections.map((section, i) => (
        <div className="client-note-section" key={i}>
          {section.label && <h3>{section.label}</h3>}
          {section.fields.map((field, j) => (
            <div key={j}>
              {field.label && field.label !== section.label && <h4>{field.label}</h4>}
              {original || !field.blocks ? (
                <p>{raw ? <code>{rawNoteText(field.text)}</code> : field.text}</p>
              ) : field.blocks.map((block, index) => block.heading
                ? <h4 key={index} className="client-note-subheading">{block.text}</h4>
                : <p key={index}>{block.text}</p>)}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** A note outside the opening file is fetched only on selection. */
function RequestedNote({ file, noteId }: { file: ClientFile; noteId: number }) {
  const read = useCallback((body: unknown) => readClientNote(body, noteId), [noteId]);
  const { data, status, explanation, retry } = useZandaResource(
    appointmentsApiUrls.note({ appointmentId: file.appointmentId, clientId: file.clientId, noteId }), read,
  );
  if (data) return <NoteText note={data} />;
  if (status === "loading") return <p className="client-muted">Loading note…</p>;
  return (
    <div className="client-inline-error">Couldn’t load this note. {explanation}
      <button type="button" onClick={retry}>Try again</button>
    </div>
  );
}

function NoteContext({ note, file, booking }: { note: ClientNote; file: ClientFile; booking: AppointmentDetail }) {
  const { state } = useLocation();
  if (note.appointmentId === booking.id) return <>This session</>;
  const session = file.sessions?.find(({ id }) => id === note.appointmentId);
  if (!session) return <>{note.appointmentId ? "Linked session unavailable" : "Not linked to a session"}</>;
  const days = daysBetween(session.date, booking.date);
  const distance = days === 0 ? "same day" : `${plural(Math.abs(days), "day")} ${days > 0 ? "before" : "after"}`;
  return <Link to={clientPath(session.id)} state={state}>
    Session {formatDate(session.date, true)} · {session.startAt} · {distance} <ArrowRight size={13} />
  </Link>;
}

function NoteArticle({ booking, file, note }: { booking: AppointmentDetail; file: ClientFile; note: ClientNote }) {
  const clientNumber = file.profile?.clientNumber;
  const loaded = file.opening?.noteId === note.id ? file.opening.note : null;
  return (
    <article className="client-note">
      <header>
        <h3>{note.name}</h3>
        <p>{note.date ? formatDate(note.date, true) : "Undated"}{note.author && ` · By ${note.author}`}</p>
        <p><NoteContext note={note} booking={booking} file={file} /></p>
        <div className="client-chips">
          <span>{note.type}</span>
          <span className="client-status" data-state={note.status}>{note.status}</span>
          {clientNumber && (
            <a href={zandaNotesUrl({ clientNumber, noteNumber: note.number })} target="_blank" rel="noopener noreferrer">
              Open in Zanda <ExternalLink size={12} />
            </a>
          )}
        </div>
      </header>
      {loaded && loaded !== "unavailable" ? <NoteText note={loaded} /> : <RequestedNote file={file} noteId={note.id} />}
    </article>
  );
}

export function SessionNotePanel({ booking, file, onOpenNote }: {
  booking: AppointmentDetail; file: ClientFile; onOpenNote: (id: number) => void;
}) {
  const { state } = useLocation();
  const current = file.notes?.find(note => note.id === file.opening?.noteId);
  return (
    <section className="client-panel">
      <div className="client-panel-head">
        <h2><FileText /> {current?.appointmentId === booking.id ? "Session note" : "Last clinical note"}</h2>
        {current ? (
          <button type="button" className="client-text-button" onClick={() => onOpenNote(current.id)}>
            Browse notes <ArrowRight size={14} />
          </button>
        ) : <Link to={clientPath(booking.id, "notes")} replace state={state}>Browse notes <ArrowRight size={14} /></Link>}
      </div>
      {file.opening?.note === "unavailable" ? <p className="client-muted">The note didn’t load. Open Notes to try again.</p>
        : current ? <NoteArticle booking={booking} file={file} note={current} />
        : <p className="client-muted">{!file.notes ? "Notes unavailable."
          : file.notes.length ? "No clinical note linked to this session or dated through this day."
          : "No notes recorded for this client yet."}</p>}
    </section>
  );
}

function matchesSearch(note: ClientNote, query: string) {
  if (!query) return true;
  const date = note.date ? `${formatDate(note.date, true)} ${note.date}` : "undated";
  return [note.name, note.author, date].join(" ").toLowerCase().includes(query);
}

/** Use listing metadata for search. Filtering never requests note text or changes the open note. */
export function NoteReader({ booking, file, selected, onSelect }: {
  booking: AppointmentDetail; file: ClientFile; selected: number | null; onSelect: (noteId: number) => void;
}) {
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const panel = useRef<HTMLElement>(null);
  const { notes } = file;
  if (!notes?.length) return <p className="client-message">{notes ? "No notes recorded for this client yet." : "Notes unavailable."}</p>;

  const query = search.trim().toLowerCase();
  const visible = notes.filter(note => matchesSearch(note, query) && (!filter || note.type === filter || note.status === filter
    || (filter === "session" && note.appointmentId === booking.id)));
  const current = notes.find(note => note.id === selected);
  const index = visible.findIndex(note => note.id === selected);

  function open(note: ClientNote) {
    onSelect(note.id);
    requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start" }));
  }

  return (
    <div className="client-notes">
      <section className="client-panel client-note-index">
        <div className="client-panel-head">
          <h2><FileText /> Notes · {visible.length}</h2>
          <select aria-label="Filter notes" value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="">All notes</option>
            <option value="session">This session</option>
            <option value="Clinical">Clinical</option>
            <option value="Admin">Admin</option>
            <option value="Draft">Drafts</option>
          </select>
        </div>
        <label className="client-search">
          <Search size={16} />
          <input type="search" autoComplete="off" spellCheck={false} aria-label="Search notes by title, author or date"
            value={search} onChange={event => setSearch(event.target.value)} placeholder="Title, author or date" />
        </label>
        {!visible.length && <p className="client-muted">No matching notes.</p>}
        <div className="client-note-list">
          {visible.map(note => (
            <button key={note.id} type="button" aria-pressed={note.id === selected} onClick={() => open(note)}>
              <strong>{note.name}</strong>
              <span>{note.date ? formatDate(note.date, true) : "Undated"} · {note.type}
                {note.status === "Draft" && <b> · Draft</b>}
                {note.appointmentId === booking.id && " · This session"}</span>
              {note.author && <span>{note.author}</span>}
            </button>
          ))}
        </div>
      </section>
      <section className="client-panel client-reader" ref={panel}>
        {current && index === -1 && <p className="client-muted">The open note is outside these results.</p>}
        {index >= 0 && visible.length > 1 && (
          <div className="client-note-nav">
            <button type="button" disabled={index === visible.length - 1} onClick={() => open(visible[index + 1])}>
              <ChevronLeft size={15} /> Older
            </button>
            <span>{index + 1} of {visible.length}</span>
            <button type="button" disabled={index === 0} onClick={() => open(visible[index - 1])}>
              Newer <ChevronRight size={15} />
            </button>
          </div>
        )}
        {current ? <NoteArticle key={current.id} booking={booking} file={file} note={current} />
          : <p className="client-muted">Choose a note to read.</p>}
      </section>
    </div>
  );
}
