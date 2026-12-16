import type { AppointmentInvoice, InvoiceStatus } from "../../contracts/appointmentContract.ts";
import type { Invoice } from "./contracts.ts";
import { cents, dateOf, linkedId, nameOf, text } from "./records.ts";

type InvoiceTotals = { charges: number; paid: number; balance: number };

/** The number staff see in Zanda, which the API gives as a number or as text. */
export function invoiceNumber(invoice: Invoice) {
  return typeof invoice.invoiceNumber === "number" ? String(invoice.invoiceNumber) : text(invoice.invoiceNumber);
}

/** Whole cents, or null when either total is unreadable. A negative balance is a credit. */
export function invoiceTotals(invoice: Invoice): InvoiceTotals | null {
  const charges = cents(invoice.totalCharges);
  const paid = cents(invoice.totalPayments);
  return charges === null || paid === null ? null : { charges, paid, balance: charges - paid };
}

/** Whether every active invoice field the integration reads is usable. Unusable responses are not cached. */
export function isReadableInvoice(invoice: Invoice) {
  return !invoice.isActive || (invoiceTotals(invoice) !== null
    && [invoice.emailedAt, invoice.invoiceDate, invoice.invoiceDueDate].every(value => value == null || dateOf(value) !== null));
}

function invoiceStatus({ charges, paid, balance }: InvoiceTotals): InvoiceStatus {
  if (balance < 0) return "Credit";
  if (balance === 0) return charges === 0 ? "No charge" : "Paid";
  return paid > 0 ? "Part paid" : "Unpaid";
}

/** Null when the invoice belongs to another appointment or its totals cannot be read. */
export function toAppointmentInvoice(invoice: Invoice, appointmentId: number): AppointmentInvoice | null {
  if (invoice.appointment != null && linkedId(invoice.appointment) !== appointmentId) return null;
  if (!invoice.isActive) return { status: "Deleted" };

  const totals = invoiceTotals(invoice);
  if (!totals) return null;

  return {
    status: invoiceStatus(totals),
    ...totals,
    number: invoiceNumber(invoice),
    payer: text(invoice.payableBy) ?? nameOf(invoice.providedTo),
    issued: dateOf(invoice.invoiceDate),
    due: dateOf(invoice.invoiceDueDate),
    emailed: dateOf(invoice.emailedAt),
    items: Array.isArray(invoice.invoiceItems)
      ? invoice.invoiceItems.map(nameOf).filter((name): name is string => name !== null)
      : [],
  };
}
