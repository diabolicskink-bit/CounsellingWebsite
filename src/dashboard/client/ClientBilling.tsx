import { ExternalLink, Receipt } from "lucide-react";
import { getPerthDateKey } from "../../shared/dates";
import { isOverdue, type AppointmentInvoice } from "../../shared/zanda/billing";
import { zandaInvoiceUrl } from "../practice/zandaLinks";
import type { AppointmentDetail } from "../../shared/zanda/appointments";
import type { ClientFile } from "../../shared/zanda/client";
import { formatCents } from "../practice/appointmentFormat";
import { formatDate } from "../format";
import useNow from "../useNow";

function Invoice({ invoice, today }: { invoice: AppointmentInvoice | null; today: string }) {
  if (!invoice) return <p className="client-muted">A linked invoice is unavailable.</p>;
  if (invoice.status === "Deleted") return <p className="client-muted">Linked invoice deleted.</p>;
  const overdue = isOverdue(invoice, today);
  const link = invoice.number && zandaInvoiceUrl(invoice.number);
  return (
    <article className="client-invoice">
      <div>
        <strong>{link ? <a href={link} target="_blank" rel="noopener noreferrer">Invoice #{invoice.number} <ExternalLink size={12} /></a>
          : `Invoice${invoice.number ? ` #${invoice.number}` : ""}`}</strong>
        <span className="client-status" data-state={overdue ? "Overdue" : invoice.status}>
          {invoice.status}{overdue && " · Overdue"}
        </span>
      </div>
      <p>
        {formatCents(invoice.charges)} charged · {formatCents(invoice.paid)} paid
        {invoice.balance !== 0 && ` · ${formatCents(Math.abs(invoice.balance))} ${invoice.balance < 0 ? "credit" : "owing"}`}
      </p>
      <p className="client-muted">{[
        invoice.items.join(", "), invoice.payer && `Payable by ${invoice.payer}`, invoice.due && `Due ${formatDate(invoice.due, true)}`,
        invoice.emailed ? `Emailed ${formatDate(invoice.emailed, true)}` : "Not emailed",
      ].filter(Boolean).join(" · ")}</p>
    </article>
  );
}

/** This booking's invoices, then everything the client still owes. */
export function ClientBilling({ booking, unpaid }: { booking: AppointmentDetail; unpaid: ClientFile["unpaid"] }) {
  const today = getPerthDateKey(new Date(useNow()));
  const total = unpaid?.reduce((sum, invoice) => sum + invoice.balance, 0) ?? 0;

  return (
    <section className="client-panel">
      <h2><Receipt /> Billing</h2>
      <h3 className="client-subhead">This booking</h3>
      {!booking.invoices ? <p className="client-muted">Invoice details unavailable.</p>
        : !booking.invoices.length ? <p className="client-muted">No invoice linked.</p>
        : booking.invoices.map((invoice, i) => <Invoice key={i} invoice={invoice} today={today} />)}
      <h3 className="client-subhead">Unpaid{unpaid && unpaid.length > 0 && <span>{formatCents(total)}</span>}</h3>
      {!unpaid ? <p className="client-muted">Unpaid invoices unavailable.</p>
        : !unpaid.length ? <p className="client-muted">Nothing owing.</p>
        : (
          <ul className="client-unpaid">
            {unpaid.map((invoice, i) => {
              const link = invoice.number && zandaInvoiceUrl(invoice.number);
              const label = invoice.number ? `#${invoice.number}` : "No number";
              return (
                <li key={i}>
                  {link ? <a href={link} target="_blank" rel="noopener noreferrer">{label}</a> : <span>{label}</span>}
                  <span>{invoice.date ? formatDate(invoice.date, true) : "No date"}</span>
                  <strong>{formatCents(invoice.balance)}</strong>
                  <span className="client-chips">
                    {invoice.appointmentId === booking.id && <span>This booking</span>}
                    {isOverdue(invoice, today) && <span className="client-status" data-state="Overdue">Overdue</span>}
                    {!invoice.emailed && <span className="client-status" data-state="Not emailed">Not emailed</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
}
