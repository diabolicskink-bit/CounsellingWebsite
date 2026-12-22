import { useMemo, useRef, useState } from "react";
import {
  ArrowRight, CalendarClock, Check, ChevronLeft, ChevronRight, CircleDollarSign, ExternalLink, Mail, Receipt,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { daysBetween, getPerthDateKey } from "../../../shared/dates";
import { sum } from "../../../shared/statistics";
import { type BillingInvoice, invoiceStatus, isOverdue } from "../../../shared/zanda/billing";
import { DashboardShell } from "../../DashboardShell";
import { formatDate, plural } from "../../format";
import useNow from "../../useNow";
import { clientPath, formatCents } from "../appointmentFormat";
import { tasksPath } from "../navigation";
import { explainZandaFailure } from "../useZandaResource";
import { WorkQueue } from "../WorkQueue";
import { zandaInvoiceUrl } from "../zandaLinks";
import {
  billingPath, defaultInvoiceSort, invoiceFilter, invoiceLists, invoiceSort, invoiceSorts,
  type InvoiceFilter, type InvoiceSort,
} from "./invoiceFilters";
import useBillingStatus from "./useBillingStatus";
import "./billing.css";

const pageSize = 25;

function Payment({ invoice, today }: { invoice: BillingInvoice; today: string }) {
  const { balance, paid, due } = invoice;
  const status = invoiceStatus(invoice);
  if (balance <= 0) return status === "Credit" ? `${formatCents(-balance)} credit` : status;
  const overdue = isOverdue(invoice, today);
  return <>
    {status === "Part paid" ? `${status} · ${formatCents(paid)}` : status}
    {due ? <small className={overdue ? "billing-overdue" : undefined}>
      {overdue && `${plural(daysBetween(due, today), "day")} overdue · `}
      {due === today ? "Due today" : `Due ${formatDate(due, true)}`}
    </small> : <small>{invoice.invalidDueDate ? "Check due date in Zanda" : "No due date"}</small>}
  </>;
}

type RowProps = {
  invoice: BillingInvoice;
  today: string;
  filter: InvoiceFilter;
  sort?: InvoiceSort;
};

function InvoiceRow({ invoice, today, filter, sort }: RowProps) {
  const { number, client, payer, appointmentId, date, startAt, charges, balance, emailed } = invoice;
  const url = zandaInvoiceUrl(number);
  return <tr>
    <td>
      <strong>{appointmentId
        ? <Link to={clientPath(appointmentId, "billing")} state={{ from: "billing", filter, sort }}>
            {client ?? "Open client file"} <ChevronRight size={14} />
          </Link>
        : client ?? "Client unavailable"}</strong>
      {payer && payer !== client && <small>Payable by {payer}</small>}
      <small>{formatDate(date, true)} · {startAt}</small>
    </td>
    <td>
      <strong>{url
        ? <a href={url} target="_blank" rel="noopener noreferrer"
            title="Open invoice in Zanda" aria-label={`Open invoice #${number} in Zanda (new tab)`}>
            #{number} <ExternalLink size={14} />
          </a>
        : `#${number}`}</strong>
      <small>{formatCents(charges)}</small>
    </td>
    <td>
      {emailed ? <><span className="billing-sent"><Check size={15} /> Emailed</span><small>{formatDate(emailed, true)}</small></>
        : <span className="billing-pending"><Mail size={14} /> Not emailed</span>}
    </td>
    <td><Payment invoice={invoice} today={today} /></td>
    <td><strong>{formatCents(Math.max(0, balance))}</strong></td>
  </tr>;
}

const emptyMessages: Record<InvoiceFilter, string> = {
  all: "No past appointment invoices need attention.",
  email: "All checked invoices have a recorded email.",
  unsent: "No unpaid invoices without a recorded email.",
  unpaid: "No outstanding balances.",
  overdue: "Nothing is overdue.",
};

/** Credits and settled unsent invoices never reduce the amount to chase. */
function owing(items: BillingInvoice[]) {
  return formatCents(sum(items.map(row => Math.max(0, row.balance))));
}

type ListProps = {
  invoices: Map<string, BillingInvoice>;
  today: string;
  partial: boolean;
  query: string;
  onSearch: (query: string) => void;
};

function InvoiceList({ invoices, today, partial, query, onSearch }: ListProps) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const filter = invoiceFilter(params.get("filter"));
  const sort = invoiceSort(params.get("sort"));
  const [page, setPage] = useState(0);
  const summary = useRef<HTMLDivElement>(null);
  const lists = useMemo(() => invoiceLists(invoices.values(), today, sort), [invoices, today, sort]);
  const { all, email, unsent, unpaid, overdue } = lists;
  const unknownDeadlines = unpaid.filter(row => row.invalidDueDate).length;
  const search = query.trim().toLowerCase();
  const words = search.split(/\s+/);
  const matches = search ? lists[filter].filter(row => {
    const text = `${row.client ?? ""} ${row.payer ?? ""} #${row.number}`.toLowerCase();
    return words.every(word => text.includes(word));
  }) : lists[filter];
  const currentPage = Math.min(page, Math.max(0, Math.ceil(matches.length / pageSize) - 1));
  const first = currentPage * pageSize;
  const last = Math.min(first + pageSize, matches.length);

  function select(next: InvoiceFilter, order = sort) {
    navigate(billingPath(next, order), { replace: true });
    setPage(0);
  }

  function turnPage(next: number) {
    setPage(next);
    summary.current?.scrollIntoView({ block: "start" });
  }

  return <>
    {unknownDeadlines > 0 && <p className="practice-caution">
      Overdue totals exclude {plural(unknownDeadlines, "invoice")} with an invalid due date. Check the Unpaid list.
    </p>}
    <WorkQueue<InvoiceFilter>
      lists={[
        { key: "all", label: "To review", count: all.length, icon: Receipt, detail: "Unpaid or not emailed" },
        { key: "email", label: "Not emailed", count: email.length, icon: Mail, detail: `${unsent.length} also unpaid` },
        { key: "unpaid", label: "Unpaid", count: unpaid.length, icon: CircleDollarSign, detail: `${owing(unpaid)} outstanding` },
        { key: "overdue", label: "Overdue", count: overdue.length, icon: CalendarClock, detail: `${owing(overdue)} past due` },
      ]}
      shortcuts={[{ key: "unsent", label: "Unpaid & not emailed", count: unsent.length }]}
      selected={filter} onSelect={next => select(next)}
      searchLabel="Client, payer or invoice number" query={query} onSearch={value => { onSearch(value); setPage(0); }}
      tools={<select className="billing-sort" aria-label="Sort invoices" value={sort ?? defaultInvoiceSort(filter)}
        onChange={event => select(filter, invoiceSort(event.target.value))}>
        {invoiceSorts.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>}>
      <div className="queue-summary" ref={summary}>
        <span>{matches.length > pageSize && `${first + 1}–${last} of `}{plural(matches.length, "invoice")}
          {partial && " checked so far"}</span>
        <strong>{owing(matches)} owing{search && " in search results"}</strong>
      </div>
      {!matches.length ? <div className="queue-empty">
        {partial || (filter === "overdue" && unknownDeadlines) ? "No matches in the invoices verified so far."
          : search ? "No matching invoices." : emptyMessages[filter]}
        {filter !== "all" && <button type="button" onClick={() => select("all")}>See all to review</button>}
      </div> : <table className="billing-ledger">
        <thead><tr><th>Client & session</th><th>Invoice</th><th>Email</th><th>Payment</th><th>Balance</th></tr></thead>
        <tbody>
          {matches.slice(first, last).map(row =>
            <InvoiceRow key={row.number} invoice={row} today={today} filter={filter} sort={sort} />)}
        </tbody>
      </table>}
      {matches.length > pageSize && <div className="billing-pages">
        <button type="button" disabled={currentPage === 0} onClick={() => turnPage(currentPage - 1)}>
          <ChevronLeft size={16} /> Previous
        </button>
        <button type="button" disabled={last === matches.length} onClick={() => turnPage(currentPage + 1)}>
          Next <ChevronRight size={16} />
        </button>
      </div>}
      <p className="practice-note">
        Each invoice counts once in To review. Unpaid includes part payments. Not emailed includes settled
        invoices with no email recorded in Zanda. Open an invoice number to manage it there.
      </p>
    </WorkQueue>
  </>;
}

export default function BillingPage() {
  const today = getPerthDateKey(new Date(useNow()));
  return <BillingForDay key={today} today={today} />;
}

function BillingForDay({ today }: { today: string }) {
  const { report, refresh, resume } = useBillingStatus();
  const { status, invoices, scanned, failure, unverified } = report;
  const partial = status !== "ready" || unverified > 0;
  const [query, setQuery] = useState("");

  return <DashboardShell title="Billing" status={status} onRefresh={refresh}>
    <div className="practice-report billing">
      <header className="practice-heading">
        <div>
          <p className="dashboard-kicker">Past sessions</p>
          <h1 className="dashboard-title">Billing</h1>
          {status === "ready" && <small>{plural(scanned, "invoice")} checked across the practice</small>}
        </div>
        <Link to={tasksPath("invoice")}>Sessions missing invoices <ArrowRight size={15} /></Link>
      </header>
      {status === "loading" && <p className="practice-status">
        {scanned ? `Partial results · ${scanned} invoices checked. Loading more…` : "Checking practice invoices…"}
      </p>}
      {status === "error" && <div className="practice-caution">
        {scanned ? "Partial results. " : ""}Couldn’t finish checking invoices. {explainZandaFailure(failure)}
        <button type="button" onClick={resume}>{scanned ? "Continue" : "Try again"}</button>
      </div>}
      {unverified > 0 && <p className="practice-caution">
        Totals are incomplete. Zanda data could not be verified for {plural(unverified, "invoice")}.
      </p>}
      {(status === "ready" || scanned > 0) &&
        <InvoiceList invoices={invoices} today={today} partial={partial} query={query} onSearch={setQuery} />}
    </div>
  </DashboardShell>;
}
