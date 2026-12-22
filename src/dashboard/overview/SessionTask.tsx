import { ClipboardCheck, ExternalLink, FilePenLine, NotebookPen, Receipt } from "lucide-react";
import { Link } from "react-router-dom";
import type { PracticeReview, ReviewIssue } from "../../shared/zanda/appointments";
import { relativeDay } from "../format";
import { bookingName, clientPath } from "../practice/appointmentFormat";
import { zandaNotesUrl } from "../practice/zandaLinks";

export const issueDetails = {
  outcome: { label: "No outcome", detail: "Attendance still pending", icon: ClipboardCheck },
  note: { label: "No note", detail: "No completed clinical note", icon: NotebookPen },
  draft: { label: "Draft note", detail: "Clinical note in progress", icon: FilePenLine },
  invoice: { label: "Not invoiced", detail: "No linked invoice", icon: Receipt },
};

/** Each row counts once even when both the note and invoice need attention. */
export function SessionTask({ session, today, origin }: {
  session: PracticeReview["sessions"][number]; today: string; origin?: { from: "tasks"; issue?: ReviewIssue };
}) {
  const { id, issues, noteTarget } = session;
  return <li>
    <div className="overview-task-row">
      <Link className="overview-session-link" to={clientPath(id)} state={origin}>
        <strong>{bookingName(session)}</strong>
        <small>{relativeDay(session.date, today)} · {session.startAt}–{session.endAt}</small>
      </Link>
      <span className="overview-issues">
        {issues.map(issue => {
          const { label, detail } = issueDetails[issue];
          const note = issue === "draft" || issue === "note";
          if (note && noteTarget) {
            return <a key={issue} data-issue={issue} href={zandaNotesUrl(noteTarget)}
              title={noteTarget.noteNumber ? "Open draft in Zanda" : "Open notes in Zanda"} target="_blank" rel="noopener noreferrer">
              {label} <ExternalLink size={12} />
            </a>;
          }
          return <Link key={issue} data-issue={issue} state={origin} title={detail}
            to={clientPath(id, note ? "notes" : issue === "invoice" ? "billing" : undefined)}>{label}</Link>;
        })}
      </span>
    </div>
  </li>;
}
