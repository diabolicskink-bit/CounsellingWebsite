import { privateRoutePaths } from "../../../app/routes.ts";
import { isOverdue, newestInvoiceFirst, type BillingInvoice } from "../../../shared/zanda/billing.ts";

const filters = ["all", "email", "unsent", "unpaid", "overdue"] as const;
export type InvoiceFilter = typeof filters[number];

export const invoiceSorts = [
  ["oldest", "Oldest session"], ["newest", "Newest session"], ["balance", "Largest balance"], ["due", "Earliest due"],
] as const;
export type InvoiceSort = typeof invoiceSorts[number][0];

export function invoiceFilter(value: unknown): InvoiceFilter {
  return filters.find(key => key === value) ?? "all";
}

export function invoiceSort(value: unknown): InvoiceSort | undefined {
  return invoiceSorts.find(([key]) => key === value)?.[0];
}

export function billingPath(filter: InvoiceFilter = "all", sort?: InvoiceSort) {
  const params = new URLSearchParams();
  if (filter !== "all") params.set("filter", filter);
  if (sort) params.set("sort", sort);
  return params.size ? `${privateRoutePaths.billing}?${params}` : privateRoutePaths.billing;
}

export function defaultInvoiceSort(filter: InvoiceFilter): InvoiceSort {
  return filter === "unpaid" || filter === "overdue" ? "oldest" : "newest";
}

/** Prioritise unpaid invoices with a known deadline. Paid and undated items sort last. */
function byDue(a: BillingInvoice, b: BillingInvoice) {
  const first = a.balance > 0 ? a.due : null;
  const second = b.balance > 0 ? b.due : null;
  if (first && second) return first.localeCompare(second);
  return Number(!!second) - Number(!!first);
}

/** Review recent invoices first, but put the oldest sessions first when chasing balances. */
export function invoiceLists(invoices: Iterable<BillingInvoice>, today: string, sort?: InvoiceSort) {
  const all = [...invoices].sort((a, b) => {
    const recent = newestInvoiceFirst(a, b);
    if (sort === "balance") return b.balance - a.balance || -recent;
    if (sort === "due") return byDue(a, b) || -recent;
    return sort === "oldest" ? -recent : recent;
  });
  const email = all.filter(row => !row.emailed);
  const unsent = email.filter(row => row.balance > 0);
  const unpaid = all.filter(row => row.balance > 0);
  if (!sort) unpaid.reverse();
  const overdue = unpaid.filter(row => isOverdue(row, today));
  return { all, email, unsent, unpaid, overdue };
}
