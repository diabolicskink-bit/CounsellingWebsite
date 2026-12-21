import { useState } from "react";
import { ArrowRight, ChevronRight, Receipt, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { reviewDaysBack } from "../../shared/zanda/session";
import type { PracticeReview } from "../../shared/zanda/appointments";
import { followUpStatuses } from "../../shared/zanda/currentContinuity";
import type { OutstandingSummary } from "../../shared/zanda/billing";
import { privateRoutePaths } from "../../app/routes";
import { formatCents, clientPath, clientName, formatMinutes } from "../practice/appointmentFormat";
import { formatDayLabel, plural, relativeDay } from "../format";
import type { ZandaResource } from "../practice/useZandaResource";

function Unavailable({ status, explanation, retry, what }: Omit<ZandaResource<unknown>, "data"> & { what: string }) {
  if (status === "loading") return <p className="overview-note">Loading {what}…</p>;
  return (
    <p className="overview-note">
      Couldn’t load {what}. {explanation} <button type="button" className="overview-link-button" onClick={retry}>Try again</button>
    </p>
  );
}

export function Billing({ data: summary, ...state }: ZandaResource<OutstandingSummary>) {
  return (
    <section className="overview-card overview-billing">
      <div className="overview-card-head">
        <h2><Receipt size={19} /> Billing</h2>
        <span>Past sessions</span>
      </div>
      {summary ? (
        <>
          <div className="overview-figure">
            <strong>{formatCents(summary.balance)}</strong>
            <span>{summary.incomplete ? "outstanding so far" : "outstanding"}</span>
          </div>
          <div className="overview-pills">
            <span>{summary.count} unpaid</span>
            <span data-late={summary.overdue > 0}>{summary.overdue} overdue</span>
            <span data-pending={summary.unsent.length > 0}>{summary.unsent.length} not emailed</span>
          </div>
          {summary.incomplete && <p className="overview-note">Some invoices could not be checked. Open billing to review them.</p>}
        </>
      ) : <Unavailable {...state} what="balances" />}
      <Link className="overview-card-link" to={privateRoutePaths.billing}>
        Billing status <ArrowRight size={15} />
      </Link>
    </section>
  );
}

const visibleClients = 4;

export function Caseload({ data: review, today, ...state }: ZandaResource<PracticeReview> & { today: string }) {
  const [expanded, setExpanded] = useState(false);
  const stats = review && [
    { label: "Sessions held", value: review.attendance.completed, detail: formatMinutes(review.attendance.minutes) },
    { label: "No-shows", value: review.attendance.noShow },
    { label: "Late cancels", value: review.attendance.lateCancellation },
    { label: "Cancelled", value: review.attendance.cancelled },
  ];
  const unbooked = review?.unbooked ?? [];

  return (
    <section className="overview-card overview-caseload">
      <div className="overview-card-head">
        <h2><UsersRound size={19} /> Caseload</h2>
        <span>Last {reviewDaysBack / 7} weeks</span>
      </div>
      {review && stats ? (
        <>
          <dl className="overview-stats">
            {stats.map(({ label, value, detail }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}{detail && value > 0 && <small>{detail}</small>}</dd>
              </div>
            ))}
          </dl>
          <h3 className="overview-subhead">
            No next session booked <span>{unbooked.length}</span>
          </h3>
          {unbooked.length ? (
            <ul className="overview-people">
              {(expanded ? unbooked : unbooked.slice(0, visibleClients)).map(({ client, last }, index) => {
                const content = (
                  <>
                    <span><strong>{clientName(client)}</strong>
                      <small>Last booked {relativeDay(last.date, today)}{last.attendanceState !== "Completed" && ` · ${last.attendanceState}`}</small></span>
                    {last.id && <ChevronRight size={16} />}
                  </>
                );
                return (
                  <li key={`${last.id ?? "unknown"}-${index}`}>
                    {last.id ? <Link className="overview-task-row" to={clientPath(last.id)}>{content}</Link>
                      : <div className="overview-task-row">{content}</div>}
                  </li>
                );
              })}
            </ul>
          ) : <p className="overview-note">No clients to follow up from the profiles checked.</p>}
          {review.uncheckedStatuses > 0 && <p className="overview-note">
            Couldn’t check the status of {plural(review.uncheckedStatuses, "client")}. Refresh to check again.
          </p>}
          {unbooked.length > visibleClients && <button type="button" className="overview-more" onClick={() => setExpanded(!expanded)}>
            {expanded ? "Show fewer" : `Show ${unbooked.length - visibleClients} more`}
          </button>}
          <p className="overview-footnote">Bookings checked through {formatDayLabel(review.until)}. Excludes {followUpStatuses.join(" and ")}.</p>
        </>
      ) : <Unavailable {...state} what="caseload" />}
    </section>
  );
}
