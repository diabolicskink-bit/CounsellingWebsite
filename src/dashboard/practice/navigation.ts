import { privateRoutePaths as paths } from "../../app/routes.ts";
import { isDateKey } from "../../shared/dates.ts";
import { reviewIssues, type ReviewIssue } from "../../shared/zanda/appointments.ts";
import { isRecord } from "../../shared/zanda/validation.ts";
import { billingPath, invoiceFilter, invoiceSort } from "./billing/invoiceFilters.ts";
import { clientFilter, clientsPath } from "./clients/rosterFilters.ts";

export function schedulePath(start: string, day?: string) {
  return `${paths.schedule}?start=${start}${day ? `&day=${day}` : ""}`;
}

export function taskFilter(value: unknown) {
  return reviewIssues.find(issue => issue === value);
}

export function tasksPath(issue?: ReviewIssue) {
  return issue ? `${paths.tasks}?issue=${issue}` : paths.tasks;
}

/** Reconstruct only known private destinations. Names and search text stay out of history. */
export function clientReturn(state: unknown): { to: string; label: string } {
  if (isRecord(state)) {
    switch (state.from) {
      case "clients":
        return { label: "Clients", to: clientsPath(clientFilter(state.filter)) };
      case "billing":
        return { label: "Billing", to: billingPath(invoiceFilter(state.filter), invoiceSort(state.sort)) };
      case "tasks":
        return { label: "Session tasks", to: tasksPath(taskFilter(state.issue)) };
      case "schedule":
        return {
          label: "Schedule",
          to: isDateKey(state.start) ? schedulePath(state.start, isDateKey(state.day) ? state.day : undefined) : paths.schedule,
        };
    }
  }
  return { label: "Today", to: paths.overview };
}
