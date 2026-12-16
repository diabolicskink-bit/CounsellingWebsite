import { CalendarClock, FileText } from "lucide-react";
import { useState } from "react";
import { getPerthDateKey } from "../../../shared/dates";
import type { AppointmentDetail } from "../../../shared/zanda/appointments";
import type { ClientNote, ClientSession } from "../../../shared/zanda/client";
import { formatDate, plural, relativeDay } from "../../format";
import { sessionStatus } from "../sessionTime";
import { clinicalNote, courseSummary, sessionOutcome, type SessionOutcome } from "./clientCourse";
import useNow from "../../useNow";

const stripLimit = 60;
const listedSessions = 8;

const outcomeLabels: Record<SessionOutcome, string> = {
  completed: "Completed",
  noShow: "No show",
  late: "Late cancellation",
  withdrawn: "Cancelled or moved",
  unrecorded: "No outcome",
  upcoming: "Booked",
  other: "Other",
};

function SessionStrip({ sessions, anchorId, now }: { sessions: ClientSession[]; anchorId: number; now: number }) {
  const shown = sessions.slice(-stripLimit);
  const counts = new Map<SessionOutcome, number>();
  for (const session of sessions) {
    const outcome = sessionOutcome(session, now);
    counts.set(outcome, (counts.get(outcome) ?? 0) + 1);
  }
  return (
    <div className="client-strip-wrap">
      <div className="client-strip">
        {sessions.length > shown.length && <span>+{sessions.length - shown.length}</span>}
        {shown.map(session => {
          const outcome = sessionOutcome(session, now);
          return (
            <i key={session.id} data-outcome={outcome} data-anchor={session.id === anchorId || undefined}
              title={`${formatDate(session.date, true)} ${session.startAt} · ${outcomeLabels[outcome]}${session.id === anchorId ? " · this booking" : ""}`} />
          );
        })}
      </div>
      <ul className="client-legend">
        {(Object.keys(outcomeLabels) as SessionOutcome[]).filter(outcome => counts.get(outcome)).map(outcome => (
          <li key={outcome}><i data-outcome={outcome} /> {outcomeLabels[outcome]} {counts.get(outcome)}</li>
        ))}
      </ul>
    </div>
  );
}

/** The course of sessions: totals, a strip of every booking and the recent list. */
export function SessionHistory({ booking, sessions, notes, onOpenNote }: {
  booking: AppointmentDetail; sessions: ClientSession[] | null; notes: ClientNote[] | null; onOpenNote: (noteId: number) => void;
}) {
  const now = useNow();
  const today = getPerthDateKey(new Date(now));
  const [all, setAll] = useState(false);
  if (!sessions) {
    return <section className="client-panel"><h2><CalendarClock /> Sessions</h2><p className="client-muted">Session history unavailable.</p></section>;
  }

  const course = courseSummary(sessions, booking, now);
  const { counts } = course;
  const missed = [counts.noShow && plural(counts.noShow, "no-show"), counts.late && `${counts.late} late`].filter(Boolean);
  const newest = [...sessions].reverse();
  const anchorIndex = newest.findIndex(({ id }) => id === booking.id);
  // Keep this booking in view: start the short list a couple of bookings above it.
  const start = all ? 0 : Math.max(0, Math.min(anchorIndex - 2, newest.length - listedSessions));
  const listed = all ? newest : newest.slice(start, start + listedSessions);

  return (
    <section className="client-panel">
      <h2><CalendarClock /> Sessions</h2>
      <dl className="client-stats">
        <div><dt>Completed</dt><dd>{counts.completed}</dd>
          <small>{course.first ? `since ${formatDate(course.first.date, true)}` : "none yet"}</small></div>
        <div><dt>Attended</dt><dd>{course.attendance === null ? "–" : `${Math.round(course.attendance * 100)}%`}</dd>
          <small>{missed.length ? missed.join(" · ") : "nothing missed"}</small></div>
        <div><dt>Usual gap</dt><dd>{course.usualGap === null ? "–" : `${course.usualGap} days`}</dd>
          <small>recent sessions</small></div>
        <div><dt>Next</dt><dd>{course.next ? relativeDay(course.next.date, today) : "None"}</dd>
          <small>{course.next ? course.next.startAt : "nothing booked"}</small></div>
      </dl>
      {sessions.length > 0 && <SessionStrip sessions={sessions} anchorId={booking.id} now={now} />}
      {!sessions.length ? <p className="client-muted">No bookings found.</p> : (
        <ul className="client-sessions">
          {listed.map(session => {
            const outcome = sessionOutcome(session, now);
            const label = sessionStatus(session, now).label ?? outcomeLabels[outcome];
            const note = notes && clinicalNote(notes, session.id);
            return (
              <li key={session.id} data-anchor={session.id === booking.id || undefined}>
                <span>{formatDate(session.date, true)}</span>
                <span>{session.startAt}</span>
                <span className="client-status" data-state={label}>{label}</span>
                {note ? (
                  <button type="button" title={`Read ${note.status === "Draft" ? "draft " : ""}note`} aria-label="Read note"
                    data-draft={note.status === "Draft" || undefined} onClick={() => onOpenNote(note.id)}><FileText size={15} /></button>
                ) : <span />}
                {(session.id === booking.id || session.reason) && (
                  <small>{session.id === booking.id ? "This booking" : session.reason}</small>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {sessions.length > listedSessions && (
        <button type="button" className="client-text-button client-more" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${sessions.length}`}
        </button>
      )}
    </section>
  );
}
