import { useState, type ReactNode } from "react";
import {
  CheckCheck, ChevronRight, ClipboardPen, ExternalLink, ListTodo, LoaderCircle, Mail, MailWarning, Receipt,
  RotateCw,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { OverviewEnquiryEvent } from "../../shared/reporting/reports";
import { sum } from "../../shared/statistics";
import { zandaInvoiceUrl, zandaNotesUrl } from "../practice/zandaLinks";
import { billingPath } from "../practice/billing/invoiceFilters";
import type { PracticeReview, ReviewIssue } from "../../shared/zanda/appointments";
import type { OutstandingSummary } from "../../shared/zanda/billing";
import { formatCents, bookingName, clientPath } from "../practice/appointmentFormat";
import { formatDate, plural, relativeDay, relativeTimestamp } from "../format";
import { sourceLabel } from "../analytics/visits/visitFormat";
import type { LoadStatus } from "../DashboardShell";
import { journeyLink } from "../analytics/journey/journeyNavigation";

const visibleRows = 3;

const issueLabels: Record<ReviewIssue, { label: string; detail: string }> = {
  outcome: { label: "No outcome", detail: "Attendance hasn't been recorded in Zanda" },
  note: { label: "No note", detail: "No clinical note is linked to this session" },
  draft: { label: "Draft note", detail: "The clinical note is still a draft" },
  invoice: { label: "Not invoiced", detail: "No invoice is linked to this session" },
};

type Tone = "critical" | "warning" | "info";

function SessionTask({ session, today }: { session: PracticeReview["sessions"][number]; today: string }) {
  const { id, issues, noteTarget } = session;
  const client = clientPath(id);
  return (
    <li>
      <div className="overview-task-row">
        <Link className="overview-session-link" to={client}>
          <strong>{bookingName(session)}</strong>
          <small>{relativeDay(session.date, today)} · {session.startAt}</small>
        </Link>
        <span className="overview-issues">
          {issues.map(issue => {
            const { label, detail } = issueLabels[issue];
            if (noteTarget && (issue === "note" || issue === "draft")) {
              const title = noteTarget.noteNumber ? "Open draft note in Zanda" : "Open client notes in Zanda";
              return (
                <a key={issue} data-issue={issue} href={zandaNotesUrl(noteTarget)} title={title}
                  target="_blank" rel="noopener noreferrer">
                  {label} <ExternalLink size={12} />
                </a>
              );
            }
            return <Link key={issue} data-issue={issue} to={client} title={detail}>{label}</Link>;
          })}
        </span>
      </div>
    </li>
  );
}

function TaskGroup({ icon, title, summary, tone, hint, rows }: {
  icon: ReactNode; title: string; summary?: ReactNode; tone: Tone; hint?: ReactNode; rows: ReactNode[];
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="overview-task" data-tone={tone}>
      <h3>{icon} {title} <span>{summary ?? rows.length}</span></h3>
      {hint && <p>{hint}</p>}
      <ul>{expanded ? rows : rows.slice(0, visibleRows)}</ul>
      {rows.length > visibleRows && <button type="button" className="overview-more" onClick={() => setExpanded(!expanded)}>
        {expanded ? "Show fewer" : `Show ${rows.length - visibleRows} more`}
      </button>}
    </section>
  );
}

/** One data source behind the list, so an empty list is never mistaken for a complete check. */
export type OverviewCheck = {
  label: string;
  status: LoadStatus;
  explanation?: string;
  retry: () => void;
};

type TasksProps = {
  today: string;
  review?: PracticeReview;
  billing?: OutstandingSummary;
  failedSends: OverviewEnquiryEvent[];
  checks: OverviewCheck[];
};

export function Tasks({ today, review, billing, failedSends, checks }: TasksProps) {
  const groups: ReactNode[] = [];
  let itemCount = 0;
  const add = (group: ReactNode, count: number) => {
    groups.push(group);
    itemCount += count;
  };

  if (failedSends.length) add(
    <TaskGroup key="failed" tone="critical" icon={<MailWarning size={17} />} title="Enquiry form didn't send"
      hint="No later enquiry was recorded from the same browser. They may have phoned or emailed instead."
      rows={failedSends.map(failed => (
        <li key={failed.eventId}>
          <Link className="overview-task-row" {...journeyLink(failed, "Overview")}>
            <span><strong>{relativeTimestamp(failed.occurredAt, today)}</strong>
              <small>{sourceLabel(failed.trafficSource)} visit · {failed.landingPath}</small></span>
            <ChevronRight size={16} />
          </Link>
        </li>
      ))} />, failedSends.length,
  );

  if (review?.sessions.length) add(
    <TaskGroup key="sessions" tone="warning" icon={<ClipboardPen size={17} />} title="Sessions to close off"
      rows={review.sessions.map(session => <SessionTask key={session.id} session={session} today={today} />)} />,
    review.sessions.length,
  );

  const unsent = billing?.unsent ?? [];
  if (unsent.length) add(
    <TaskGroup key="unsent" tone="warning" icon={<Mail size={17} />} title="Invoices not emailed"
      summary={formatCents(sum(unsent.map(invoice => invoice.balance)))}
      rows={unsent.map(({ number, client, date, balance }) => {
        const url = zandaInvoiceUrl(number);
        const label = (
          <>
            <span><strong>{client ?? "Client unavailable"}</strong>
              <small>#{number} · {formatDate(date, true)}</small></span>
            <span className="overview-owing">{formatCents(balance)} {url && <ExternalLink size={13} />}</span>
          </>
        );
        return (
          <li key={number}>
            {url ? <a className="overview-task-row" href={url} target="_blank" rel="noopener noreferrer"
              title="Open invoice in Zanda">{label}</a> : <div className="overview-task-row">{label}</div>}
          </li>
        );
      })} />, unsent.length,
  );

  if (billing?.overdue) add(
    <TaskGroup key="overdue" tone="critical" icon={<Receipt size={17} />} title="Overdue invoices"
      rows={[
        <li key="overdue">
          <Link className="overview-task-row" to={billingPath("overdue")}>
            <span><strong>{plural(billing.overdue, "invoice")} past due</strong>
              <small>Of {billing.count} unpaid · Review in Billing status</small></span>
            <ChevronRight size={16} />
          </Link>
        </li>,
      ]} summary={billing.overdue} />, billing.overdue,
  );

  const loading = checks.filter(check => check.status === "loading");
  const failed = checks.filter(check => check.status === "error");
  const checked = checks.length - loading.length - failed.length;
  const notesUnavailable = review?.notesChecked === false;
  const incomplete = notesUnavailable || billing?.incomplete || failed.length > 0;
  // Sources failing for the same reason, such as a missing Zanda key, share one message and retry.
  const failures = [...new Set(failed.map(check => check.explanation ?? ""))].map(explanation => {
    const group = failed.filter(check => (check.explanation ?? "") === explanation);
    return { explanation, labels: group.map(check => check.label), retry: () => group.forEach(check => check.retry()) };
  });

  return (
    <section className="overview-card overview-tasks">
      <div className="overview-card-head">
        <h2><ListTodo size={19} /> To do</h2>
        {itemCount > 0 && <span className="overview-count">{itemCount}</span>}
      </div>
      {groups}
      {!groups.length && !loading.length && checked > 0 && (
        <div className="overview-clear">
          <CheckCheck size={18} />
          <span>
            <strong>{incomplete ? "Nothing found in the checks that finished" : "Nothing waiting"}</strong>
            {review?.notesChecked && <small>Sessions since {formatDate(review.since, true)} are closed off.</small>}
          </span>
        </div>
      )}
      {(loading.length > 0 || incomplete) && (
        <footer className="overview-checks">
          {notesUnavailable && <p>Clinical notes couldn’t be checked this time.</p>}
          {billing?.incomplete && <p>Some invoices still need checking. See Billing status.</p>}
          {loading.length > 0 && <p><LoaderCircle size={14} /> Checking {listOf(loading.map(check => check.label))}…</p>}
          {failures.map(({ explanation, labels, retry }) => (
            <p key={labels.join()} data-failed>
              <span>Couldn’t check {listOf(labels)}. {explanation}</span>
              <button type="button" onClick={retry}><RotateCw size={13} /> Retry</button>
            </p>
          ))}
        </footer>
      )}
    </section>
  );
}

function listOf(labels: string[]) {
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} or ${labels.at(-1)}` : labels[0];
}
