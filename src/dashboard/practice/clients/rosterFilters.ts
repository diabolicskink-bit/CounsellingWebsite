import { privateRoutePaths } from "../../../app/routes.ts";
import { readyForFollowUp, type BookedClient, type ContinuityReview } from "../../../shared/zanda/currentContinuity.ts";

const filters = ["all", "followUp", "unbooked", "booked", "new", "interrupted", "second"] as const;
export type ClientFilter = typeof filters[number];

export function clientFilter(value: unknown): ClientFilter {
  return filters.find(key => key === value) ?? "all";
}

export function clientsPath(filter: ClientFilter | "diary" = "all") {
  if (filter === "diary") return `${privateRoutePaths.clients}?view=diary`;
  return filter === "all" ? privateRoutePaths.clients : `${privateRoutePaths.clients}?filter=${filter}`;
}

/** An eligible follow-up or the client's next booking. Both link to a single session. */
export type RosterRow = ContinuityReview | BookedClient;

/** Match separate parts of a name in any order, in memory only. */
export function matchesName(name: string | null, query: string) {
  const text = name?.toLowerCase();
  return !!text && query.trim().toLowerCase().split(/\s+/).every(word => text.includes(word));
}

/** The server supplies follow-up priority and booking order. These subsets preserve that order. */
export function rosterLists(unbooked: ContinuityReview[], booked: BookedClient[], today: string) {
  const all: RosterRow[] = [...unbooked, ...booked];
  return {
    all,
    followUp: unbooked.filter(row => readyForFollowUp(row, today)),
    unbooked,
    booked,
    new: all.filter(row => row.awaitingSecond || ("firstSession" in row && row.firstSession)),
    interrupted: unbooked.filter(row => row.reason === "cancelled" || row.reason === "missed"),
    second: unbooked.filter(row => row.awaitingSecond),
  };
}
