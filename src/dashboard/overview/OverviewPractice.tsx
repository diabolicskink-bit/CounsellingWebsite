import { useState } from "react";
import { ArrowRight, ChevronRight, Receipt, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import type { OutstandingSummary } from "../../shared/zanda/billing";
import {
  followUpDays, followUpStatuses, readyForFollowUp, type CaseloadSummary,
} from "../../shared/zanda/currentContinuity";
import { privateRoutePaths } from "../../app/routes";
import { formatCents, clientPath } from "../practice/appointmentFormat";
import { billingPath } from "../practice/billing/invoiceFilters";
import { followUpDetail } from "../practice/clients/followUpLabels";
import { percent } from "../practice/report/reportNumbers";
import { plural } from "../format";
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
            <Link to={billingPath("unpaid")}>{summary.count} unpaid</Link>
            <Link to={billingPath("overdue")} data-late={summary.overdue > 0}>{summary.overdue} overdue</Link>
            <span data-pending={summary.unsent.length > 0}>{summary.unsent.length} unpaid and not emailed</span>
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

/** Overview's view of the Clients page: coverage and the clients to follow up, highest priority first. */
export function Caseload({ data: report, ...state }: ZandaResource<CaseloadSummary>) {
  const [expanded, setExpanded] = useState(false);
  const followUp = report?.review ?? [];
  const shown = expanded ? followUp : followUp.slice(0, visibleClients);

  return (
    <section className="overview-card overview-caseload">
      <div className="overview-card-head">
        <h2><UsersRound size={19} /> Caseload</h2>
        <Link className="overview-head-link" to={privateRoutePaths.clients}>All clients <ArrowRight size={14} /></Link>
      </div>
      {report ? (
        <>
          <dl className="overview-stats">
            <div><dt>Active clients</dt><dd>{report.active}</dd></div>
            <div><dt>Booked ahead</dt><dd>{percent(report.oneBooking + report.multipleBookings, report.active)}</dd></div>
            <div><dt>New clients</dt><dd>{report.initial}
              {report.initialOnly > report.initialBooked && <small>{report.initialOnly - report.initialBooked} unbooked</small>}</dd></div>
            <div><dt>To follow up</dt><dd>{followUp.filter(row => readyForFollowUp(row, report.today)).length}
              <small>{followUpDays}+ days</small></dd></div>
          </dl>
          <h3 className="overview-subhead">Not booked <span>{followUp.length}</span></h3>
          {followUp.length ? (
            <ul className="overview-people">
              {shown.map((row, index) => {
                const content = (
                  <>
                    <span><strong>{row.name ?? "Name unavailable"}</strong>
                      <small>{followUpDetail(row, report.today)}</small></span>
                    {row.appointmentId && <ChevronRight size={16} />}
                  </>
                );
                return (
                  <li key={row.appointmentId ?? `missing-${index}`} data-priority={readyForFollowUp(row, report.today)}>
                    {row.appointmentId
                      ? <Link className="overview-task-row" to={clientPath(row.appointmentId)}>{content}</Link>
                      : <div className="overview-task-row">{content}</div>}
                  </li>
                );
              })}
            </ul>
          ) : <p className="overview-note">No follow-ups from the appointments checked.</p>}
          {followUp.length > visibleClients && <button type="button" className="overview-more" onClick={() => setExpanded(!expanded)}>
            {expanded ? "Show fewer" : `Show ${followUp.length - visibleClients} more`}
          </button>}
          {report.unchecked.length > 0 && <p className="overview-note">
            Couldn’t check the status of {plural(report.unchecked.length, "client")}. <Link to={privateRoutePaths.clients}>Review on Clients</Link>
          </p>}
          <p className="overview-footnote">
            Includes completed, cancelled and missed sessions in the last six weeks with no booking in the next six.
            Excludes {followUpStatuses.join(" and ")}.
            Set a status on the <Link to={privateRoutePaths.clients}>Clients</Link> page.
          </p>
        </>
      ) : <Unavailable {...state} what="caseload" />}
    </section>
  );
}
