import { ArrowRight, ChevronRight, ExternalLink, Receipt, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import type { OutstandingSummary } from "../../shared/zanda/billing";
import { followUpDays, readyForFollowUp, type CaseloadSummary } from "../../shared/zanda/currentContinuity";
import { formatCents, clientPath } from "../practice/appointmentFormat";
import { billingPath } from "../practice/billing/invoiceFilters";
import { followUpDetail } from "../practice/clients/followUpLabels";
import { clientsPath } from "../practice/clients/rosterFilters";
import { zandaInvoiceUrl } from "../practice/zandaLinks";
import { formatDate, plural } from "../format";
import type { ZandaResource } from "../practice/useZandaResource";

type SourceState = Omit<ZandaResource<unknown>, "data"> & { what: string };

function Unavailable({ status, explanation, retry, what }: SourceState) {
  if (status === "loading") return <p className="overview-note">Loading {what}…</p>;
  return <p className="overview-note">
    Couldn’t load {what}. {explanation} <button type="button" className="overview-link-button" onClick={retry}>Try again</button>
  </p>;
}

const previewRows = 3;

export function Billing({ data: summary, ...state }: ZandaResource<OutstandingSummary>) {
  return <section className="overview-card overview-billing">
    <div className="overview-card-head">
      <h2><Receipt size={19} /> Billing</h2>
      <Link className="overview-head-link" to={billingPath()}>Review invoices <ArrowRight size={14} /></Link>
    </div>
    {summary ? <>
      <div className="overview-figure">
        <strong>{formatCents(summary.balance)}</strong>
        <span>{summary.incomplete ? "outstanding so far" : "outstanding"}</span>
      </div>
      <div className="overview-pills">
        <Link to={billingPath("unpaid")}>{summary.count} unpaid</Link>
        <Link to={billingPath("overdue")} data-late={summary.overdue > 0}>{summary.overdue} overdue</Link>
        <Link to={billingPath("unsent")} data-pending={summary.unsent.length > 0}>{summary.unsent.length} unpaid and not emailed</Link>
      </div>
      {summary.incomplete && <p className="overview-note">Some invoices or due dates couldn’t be checked.</p>}
      {summary.unsent.length > 0 && <>
        <h3 className="overview-subhead">Not emailed · Newest first</h3>
        <ul>{summary.unsent.slice(0, previewRows).map(({ number, client, date, balance }) => {
          const url = zandaInvoiceUrl(number);
          const label = <>
            <span><strong>{client ?? "Client unavailable"}</strong>
              <small>#{number} · {formatDate(date, true)}</small></span>
            <span className="overview-owing">{formatCents(balance)} {url && <ExternalLink size={13} />}</span>
          </>;
          return <li key={number}>{url
            ? <a className="overview-task-row" href={url} title="Open invoice in Zanda" target="_blank" rel="noopener noreferrer">{label}</a>
            : <div className="overview-task-row">{label}</div>}</li>;
        })}</ul>
        {summary.unsent.length > previewRows && <Link className="overview-card-link" to={billingPath("unsent")}>
          See all {summary.unsent.length} to email <ArrowRight size={14} /></Link>}
      </>}
    </> : <Unavailable {...state} what="balances" />}
  </section>;
}

export function Caseload({ data, ...state }: ZandaResource<CaseloadSummary>) {
  const rows = data?.review ?? [];
  const priority = data ? rows.filter(row => readyForFollowUp(row, data.today)).length : 0;
  const second = rows.filter(row => row.awaitingSecond).length;
  return <section className="overview-card overview-caseload">
    <div className="overview-card-head">
      <h2><UsersRound size={19} /> Follow-up</h2>
      <Link className="overview-head-link" to={clientsPath("unbooked")}>Review clients <ArrowRight size={14} /></Link>
    </div>
    {data ? <>
      <div className="overview-pills">
        <Link to={clientsPath("unbooked")}>{rows.length} unbooked</Link>
        <Link to={clientsPath("followUp")} data-pending={priority > 0}>{priority} at {followUpDays}+ days</Link>
        <Link to={clientsPath("second")}>{second} awaiting a second visit</Link>
      </div>
      {rows.length ? <ul className="overview-people">
        {rows.slice(0, previewRows).map((row, index) => {
          const content = <>
            <span><strong>{row.name ?? "Name unavailable"}</strong>
              <small>{followUpDetail(row, data.today)}</small></span>
            {row.appointmentId && <ChevronRight size={16} />}
          </>;
          return <li key={row.appointmentId ?? `missing-${index}`} data-priority={readyForFollowUp(row, data.today)}>
            {row.appointmentId ? <Link className="overview-task-row" to={clientPath(row.appointmentId)}>{content}</Link>
              : <div className="overview-task-row">{content}</div>}
          </li>;
        })}
      </ul> : <p className="overview-note">No follow-ups from the appointments checked.</p>}
      {data.unchecked.length + data.unlinked + data.unresolved > 0 &&
        <p className="overview-note">Some statuses, outcomes or bookings couldn’t be verified. <Link to={clientsPath()}>Check Clients</Link></p>}
      <Link className="overview-card-link" to={clientsPath("diary")}>
        {plural(data.active, "active client")} · {data.oneBooking + data.multipleBookings} booked ahead <ArrowRight size={14} />
      </Link>
    </> : <Unavailable {...state} what="follow-ups" />}
  </section>;
}
