import { ArrowRight, ExternalLink, Receipt, Wallet } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import type { AppointmentDetail } from "../../../shared/zanda/appointments";
import { isOverdue, type AppointmentInvoice } from "../../../shared/zanda/billing";
import { formatDate, plural } from "../../format";
import { clientPath, formatCents } from "../appointmentFormat";
import { zandaInvoiceUrl } from "../zandaLinks";
import type { ClientAccount } from "./clientAccount";

function InvoiceNumber({ number }: { number: string | null }) {
  if (!number) return <span>Number unavailable</span>;
  const url = zandaInvoiceUrl(number);
  return url ? <a href={url} target="_blank" rel="noopener noreferrer">#{number} <ExternalLink size={13} /></a>
    : <span>#{number}</span>;
}

function Invoice({ invoice, today }: { invoice: AppointmentInvoice | null; today: string }) {
  if (!invoice) return <p className="client-muted">A linked invoice is unavailable.</p>;
  if (invoice.status === "Deleted") return <p className="client-muted">Linked invoice deleted.</p>;
  const overdue = isOverdue(invoice, today);
  return (
    <article className="client-invoice">
      <div>
        <strong>Invoice <InvoiceNumber number={invoice.number} /></strong>
        <span className="client-status" data-state={overdue ? "Overdue" : invoice.status}>
          {invoice.status}{overdue && " · Overdue"}
        </span>
      </div>
      <p className="client-muted">{[invoice.items.join(", "), invoice.payer && `Payable by ${invoice.payer}`].filter(Boolean).join(" · ")}</p>
      <dl className="client-stats">
        <div><dt>Charged</dt><dd>{formatCents(invoice.charges)}</dd></div>
        <div><dt>Paid</dt><dd>{formatCents(invoice.paid)}</dd></div>
        <div><dt>{invoice.balance < 0 ? "Credit" : "Owing"}</dt><dd>{formatCents(Math.abs(invoice.balance))}</dd></div>
      </dl>
      <p>{[
        invoice.issued && `Issued ${formatDate(invoice.issued, true)}`,
        invoice.due ? `Due ${formatDate(invoice.due, true)}` : invoice.balance > 0 && "Due date unavailable",
      ].filter(Boolean).join(" · ")}</p>
      {invoice.emailed ? <p>Emailed {formatDate(invoice.emailed, true)}</p>
        : <p data-tone="warning">No email recorded</p>}
    </article>
  );
}

function Unpaid({ booking, account }: { booking: AppointmentDetail; account: ClientAccount }) {
  const { state } = useLocation();
  const { today, unpaid, total, overdue, unknownDeadlines } = account;
  if (!unpaid) return <p className="client-muted">Couldn’t verify the full balance. Check unpaid invoices in Zanda.</p>;
  if (!unpaid.length) return <p>Nothing owing.</p>;
  return <>
    <strong className="client-balance">{formatCents(total)}</strong>
    <p>{plural(unpaid.length, "unpaid invoice")}{overdue > 0 && ` · ${overdue} overdue`}</p>
    {unknownDeadlines > 0 && <p data-tone="warning">
      Overdue totals exclude {plural(unknownDeadlines, "invoice")} with an invalid due date.
    </p>}
    <ul className="client-unpaid">
      {unpaid.map((invoice, i) => {
        const { date, due, appointmentId } = invoice;
        const label = formatDate(date, true);
        return (
          <li key={i}>
            <InvoiceNumber number={invoice.number} />
            <strong>{formatCents(invoice.balance)}</strong>
            <div>
              {!appointmentId ? `Issued ${label}` : appointmentId === booking.id ? "This booking"
                : <Link to={clientPath(appointmentId, "billing")} state={state}>
                  Session {label} <ArrowRight size={13} />
                </Link>}
              <p className="client-muted">{due ? `Due ${formatDate(due, true)}`
                : invoice.invalidDueDate ? "Check due date in Zanda" : "No due date"}</p>
            </div>
            <span className="client-chips">
              {isOverdue(invoice, today) && <span className="client-status" data-state="Overdue">Overdue</span>}
              {!invoice.emailed && <span className="client-status" data-state="Not emailed">No email recorded</span>}
            </span>
          </li>
        );
      })}
    </ul>
  </>;
}

export function ClientBilling({ booking, account }: { booking: AppointmentDetail; account: ClientAccount }) {
  return (
    <div className="client-billing">
      <section className="client-panel">
        <h2><Receipt /> This booking</h2>
        {!account.bookingPast ? <p className="client-muted">Billing appears after the session ends.</p>
          : !booking.invoices ? <p className="client-muted">Invoice details unavailable.</p>
          : !booking.invoices.length ? <p className="client-muted">No invoice linked.</p>
          : booking.invoices.map((invoice, i) => <Invoice key={i} invoice={invoice} today={account.today} />)}
      </section>
      <section className="client-panel">
        <h2><Wallet /> Total owing</h2>
        <Unpaid booking={booking} account={account} />
      </section>
    </div>
  );
}
