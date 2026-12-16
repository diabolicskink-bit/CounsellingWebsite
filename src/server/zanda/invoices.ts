import { invoiceStatus, type AppointmentInvoice, type InvoiceTotals } from "../../contracts/billingContract.ts";
import type { Invoice } from "./contracts.ts";
import { cents, dateOf, linkedId, nameOf, text } from "./records.ts";

/** The number staff see in Zanda, which the API gives as a number or as text. */
export function invoiceNumber(invoice: Invoice) {
  return typeof invoice.invoiceNumber === "number" ? String(invoice.invoiceNumber) : text(invoice.invoiceNumber);
}

/** Whole cents, or null when either total is unreadable. A negative balance is a credit. */
export function invoiceTotals(invoice: Invoice): InvoiceTotals | null {
  const charges = cents(invoice.totalCharges);
  const paid = cents(invoice.totalPayments);
  if (charges === null || paid === null) return null;
  const balance = charges - paid;
  return Number.isSafeInteger(balance) ? { charges, paid, balance } : null;
}

/** Whether every active invoice field the integration reads is usable. Unusable responses are not cached. */
export function isReadableInvoice(invoice: Invoice) {
  if (invoice.appointment != null && linkedId(invoice.appointment) === null) return false;
  return !invoice.isActive || (invoiceTotals(invoice) !== null
    && [invoice.emailedAt, invoice.invoiceDate, invoice.invoiceDueDate].every(value => value == null || dateOf(value) !== null));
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
