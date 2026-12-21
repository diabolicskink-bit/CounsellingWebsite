import { useMemo, useState } from "react";
import {
  CalendarClock, Check, ChevronLeft, ChevronRight, CircleDollarSign, ExternalLink, Mail, Receipt, Search,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { getPerthDateKey } from "../../../shared/dates";
import { sum } from "../../../shared/statistics";
import { type BillingInvoice, invoiceStatus, isOverdue } from "../../../shared/zanda/billing";
import { zandaInvoiceUrl } from "../zandaLinks";
import { DashboardShell } from "../../DashboardShell";
import { formatCents, clientPath } from "../appointmentFormat";
import { formatDate, plural } from "../../format";
import useNow from "../../useNow";
import { invoiceFilter, invoiceLists, type InvoiceFilter } from "./invoiceFilters";
import useBillingStatus from "./useBillingStatus";
import { explainZandaFailure } from "../useZandaResource";
import "./billing.css";

const pageSize = 25;

function InvoiceRow({ invoice, today, filter }: { invoice: BillingInvoice; today: string; filter: InvoiceFilter }) {
  const { number, client, payer, appointmentId, date, startAt, due, charges, paid, balance, emailed } = invoice;
  const status = invoiceStatus(invoice);
  const overdue = isOverdue(invoice, today);
  const url = zandaInvoiceUrl(number);
  const session = `${formatDate(date, true)} · ${startAt}`;
  return (
    <tr>
      <td>
        <strong>{client ?? "Client unavailable"}</strong>
        {payer && payer !== client && <small>Payable by {payer}</small>}
        <small>
          {appointmentId ? (
            <Link to={clientPath(appointmentId)} state={{ from: "billing", filter }} title="Open client page">{session}</Link>
          ) : session}
        </small>
      </td>
      <td>
        <strong>
          {url ? (
            <a href={url} target="_blank" rel="noopener noreferrer"
              title="Open invoice in Zanda" aria-label={`Open invoice #${number} in Zanda (new tab)`}>
              #{number} <ExternalLink size={14} aria-hidden="true" />
            </a>
          ) : `#${number}`}
        </strong>
        <small>{formatCents(charges)}</small>
      </td>
      <td>
        {emailed ? <><span className="billing-sent"><Check size={15} /> Emailed</span><small>{formatDate(emailed, true)}</small></>
          : <span className="billing-pending"><Mail size={14} /> Not emailed</span>}
      </td>
      <td>
        {balance > 0 ? (
          <>
            {status === "Part paid" ? `${status} · ${formatCents(paid)}` : status}
            <small className={overdue ? "billing-overdue" : undefined}>
              {due ? `${overdue ? "Overdue since" : "Due"} ${formatDate(due, true)}` : "No due date"}
            </small>
          </>
        ) : status === "Credit" ? `${formatCents(-balance)} credit` : status}
      </td>
      <td><strong>{formatCents(Math.max(0, balance))}</strong></td>
    </tr>
  );
}

function InvoiceList({ invoices, partial }: { invoices: Map<string, BillingInvoice>; partial: boolean }) {
  const [params, setParams] = useSearchParams();
  const filter = invoiceFilter(params.get("filter"));
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const today = getPerthDateKey(new Date(useNow()));
  const lists = useMemo(() => invoiceLists(invoices.values(), today), [invoices, today]);
  const { all: rows, email: unsent, unpaid, overdue } = lists;
  const owing = (items: BillingInvoice[]) => formatCents(sum(items.map(row => row.balance)));
  const tabs = [
    { key: "all", label: "To review", items: rows, icon: Receipt, hint: "Distinct invoices" },
    { key: "email", label: "Not emailed", items: unsent, icon: Mail, hint: `${unsent.filter(row => row.balance > 0).length} also unpaid` },
    { key: "unpaid", label: "Unpaid", items: unpaid, icon: CircleDollarSign, hint: `${owing(unpaid)} outstanding` },
    { key: "overdue", label: "Overdue", items: overdue, icon: CalendarClock, hint: `${owing(overdue)} past due` },
  ] as const;
  const selected = lists[filter];
  const search = query.trim().toLowerCase();
  const matches = search ? selected.filter(row =>
    [row.client, row.payer, `#${row.number}`].some(value => value?.toLowerCase().includes(search))) : selected;
  const currentPage = Math.min(page, Math.max(0, Math.ceil(matches.length / pageSize) - 1));
  const first = currentPage * pageSize;
  const last = Math.min(first + pageSize, matches.length);
  return (
    <>
      <div className="billing-filters">
        {tabs.map(({ key, label, items, icon: Icon, hint }) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => {
            setParams(key === "all" ? {} : { filter: key }, { replace: true });
            setPage(0);
          }}>
            <span><Icon size={18} /> {label}</span>
            <strong>{items.length}</strong>
            <small>{hint}</small>
          </button>
        ))}
      </div>
      <section className="billing-ledger">
        <div className="billing-toolbar">
          <label>
            <Search size={16} />
            <input type="search" value={query} placeholder="Client, payer or invoice number"
              aria-label="Search by client, payer or invoice number"
              onChange={event => { setQuery(event.target.value); setPage(0); }} />
          </label>
          {matches.length > 0 && <span>{first + 1}–{last} of {matches.length}</span>}
        </div>
        {matches.length === 0 ? (
          <p className="billing-empty">
            {partial ? "No matches in the invoices checked so far." : search ? "No matching invoices."
              : filter === "email" ? "No invoices awaiting email." : filter === "unpaid" ? "No outstanding balances."
              : filter === "overdue" ? "Nothing is overdue."
              : "No past appointment invoices need attention."}
          </p>
        ) : (
          <table>
            <thead><tr><th>Client & session</th><th>Invoice</th><th>Email</th><th>Payment</th><th>Balance</th></tr></thead>
            <tbody>
              {matches.slice(first, last).map(row => <InvoiceRow key={row.number} invoice={row} today={today} filter={filter} />)}
            </tbody>
          </table>
        )}
        {matches.length > pageSize && (
          <div className="billing-pages">
            <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16} /> Previous</button>
            <button type="button" disabled={last === matches.length} onClick={() => setPage(currentPage + 1)}>Next <ChevronRight size={16} /></button>
          </div>
        )}
      </section>
    </>
  );
}

export default function BillingPage() {
  const { report, refresh, resume } = useBillingStatus();
  const { status, invoices, scanned, failure, unverified } = report;
  const partial = status !== "ready" || unverified > 0;
  return (
    <DashboardShell title="Billing status" status={status} onRefresh={refresh}>
      <div className="billing">
        <div className="signal-report__intro">
          <p className="signal-kicker">Whole practice · Past appointments</p>
          <h1>Billing status</h1>
        </div>
        <p className="billing-description">Email status reflects what Zanda recorded. Unpaid includes part payments.</p>
        {status === "loading" && <p className="billing-notice">
          {scanned ? `Partial results · ${scanned} invoices checked. Loading more…` : "Checking practice invoices…"}
        </p>}
        {status === "error" && (
          <div className="billing-notice">
            {scanned ? "Partial results. " : ""}Couldn’t finish checking invoices. {explainZandaFailure(failure)}
            <button type="button" onClick={resume}>{scanned ? "Continue" : "Try again"}</button>
          </div>
        )}
        {unverified > 0 && <p className="billing-notice">
          Totals are incomplete. Zanda data could not be verified for {plural(unverified, "invoice")}.
        </p>}
        {(status === "ready" || scanned > 0) && <InvoiceList invoices={invoices} partial={partial} />}
      </div>
    </DashboardShell>
  );
}
