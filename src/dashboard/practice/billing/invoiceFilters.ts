import { privateRoutePaths } from "../../../app/routes.ts";
import { isOverdue, newestInvoiceFirst, type BillingInvoice } from "../../../shared/zanda/billing.ts";

const filters = ["all", "email", "unpaid", "overdue"] as const;
export type InvoiceFilter = typeof filters[number];

export function invoiceFilter(value: unknown): InvoiceFilter {
  return filters.find(key => key === value) ?? "all";
}

export function billingPath(filter: InvoiceFilter) {
  return filter === "all" ? privateRoutePaths.billing : `${privateRoutePaths.billing}?filter=${filter}`;
}

/** Review recent invoices first, but put the oldest sessions first when chasing balances. */
export function invoiceLists(invoices: Iterable<BillingInvoice>, today: string) {
  const all = [...invoices].sort(newestInvoiceFirst);
  const email = all.filter(row => !row.emailed);
  const unpaid = all.filter(row => row.balance > 0).reverse();
  const overdue = unpaid.filter(row => isOverdue(row, today));
  return { all, email, unpaid, overdue };
}
