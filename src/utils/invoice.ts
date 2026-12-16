import type { BillingInvoice, InvoiceTotals } from "../contracts/billingContract.ts";

export function invoiceStatus({ charges, paid, balance }: InvoiceTotals) {
  if (balance < 0) return "Credit";
  if (balance === 0) return charges === 0 ? "No charge" : "Paid";
  return paid > 0 ? "Part paid" : "Unpaid";
}

export function isOverdue(invoice: Pick<BillingInvoice, "balance" | "due">, today: string) {
  return invoice.balance > 0 && invoice.due !== null && invoice.due < today;
}

export function newestInvoiceFirst(a: BillingInvoice, b: BillingInvoice) {
  return b.date.localeCompare(a.date) || b.startAt.localeCompare(a.startAt);
}
