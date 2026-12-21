import { isDateKey } from "../dates.ts";
import { sum } from "../statistics.ts";
import { isCount, isRecord } from "./validation.ts";

export const initialWindowDays = 28;
/** Upper bounds of the session-count bands: 1, 2, 3, 4 and 5 or more. */
export const frequencyBands = [1, 2, 3, 4] as const;
/** Upper bounds of the gap bands in days: 0–7, 8–14, 15–21, 22–28 and 29 or more. */
export const gapBands = [7, 14, 21, 28] as const;
export const continuityGroups = ["initial", "continuing", "other"] as const;
export type ContinuityGroup = typeof continuityGroups[number];

/** One client profile contributes at most one flagged start to each period. */
export type InitialSessions = {
  total: number;
  observed: number;
  second: number;
  third: number;
  recent: number;
  recentReturned: number;
  recentThird: number;
  recentBooked: number;
  incomplete: number;
};

type Distribution = [number, number, number, number, number];

export type ContinuityPeriod = {
  clients: number;
  sessions: number;
  unlinked: number;
  /** One, two, three, four or at least five sessions. */
  frequency: Distribution;
  initials: InitialSessions;
};

export type GroupTotals = { clients: number; sessions: number; repeat: number };
export type FollowUp = { attended: number; booked: number; unresolved: number; none: number };
export type ContinuityReport = {
  start: string;
  end: string;
  current: ContinuityPeriod;
  previous: ContinuityPeriod;
  /** Includes clients marked initial this period who also attended in the preceding period. */
  overlap: number;
  groups: Record<ContinuityGroup, GroupTotals>;
  /** Sessions are paired across both periods, with the later session in the selected one. */
  gaps: { median: number | null; counts: Distribution };
  /** Absent means previous period only. */
  after: Record<ContinuityGroup | "absent", FollowUp> | null;
};
export type ContinuityResponse = { report: ContinuityReport };

function isDistribution(value: unknown, bands: readonly number[]): value is Distribution {
  return Array.isArray(value) && value.length === bands.length + 1 && value.every(isCount);
}

function isInitials(value: unknown): value is InitialSessions {
  if (!isRecord(value)) return false;
  const { total, observed, second, third, recent, recentReturned, recentThird, recentBooked, incomplete } = value;
  return isCount(total) && isCount(observed) && isCount(second) && isCount(third)
    && isCount(recent) && isCount(recentReturned) && isCount(recentThird) && isCount(recentBooked) && isCount(incomplete)
    && total === observed + recent + incomplete && third <= second && second <= observed
    && recentThird <= recentReturned && recentReturned + recentBooked <= recent;
}

function isPeriod(value: unknown): value is ContinuityPeriod {
  if (!isRecord(value)) return false;
  const { clients, sessions, frequency, initials } = value;
  // A client in band `i` held at least `i + 1` sessions.
  return isCount(clients) && isCount(sessions) && isCount(value.unlinked)
    && isInitials(initials) && initials.total <= clients && isDistribution(frequency, frequencyBands)
    && sum(frequency) === clients
    && sum(frequency.map((count, band) => count * (band + 1))) <= sessions;
}

function isGroup(value: unknown): value is GroupTotals {
  return isRecord(value) && isCount(value.clients) && isCount(value.sessions)
    && isCount(value.repeat) && value.repeat <= value.clients && value.sessions >= value.clients + value.repeat;
}

function isGroups(value: unknown): value is Record<ContinuityGroup, GroupTotals> {
  return isRecord(value) && continuityGroups.every(key => isGroup(value[key]));
}

function isFollowUp(value: unknown, clients: number) {
  return isRecord(value) && isCount(value.attended) && isCount(value.booked) && isCount(value.unresolved)
    && isCount(value.none) && value.attended + value.booked + value.unresolved + value.none === clients;
}

function isReport(report: unknown): report is ContinuityReport {
  if (!isRecord(report)) return false;
  const { current, previous, overlap, groups, gaps, after } = report;
  if (!isPeriod(current) || !isPeriod(previous) || !isGroups(groups) || !isCount(overlap)
    || !isRecord(gaps) || !isDistribution(gaps.counts, gapBands) || (after !== null && !isRecord(after))) return false;
  const rows = continuityGroups.map(key => groups[key]);
  const intervals = current.sessions - current.clients + overlap;
  return groups.initial.clients === current.initials.total
    && overlap >= groups.continuing.clients && overlap <= groups.continuing.clients + groups.initial.clients
    && overlap <= previous.clients
    && sum(gaps.counts) === intervals
    && (intervals ? typeof gaps.median === "number" && Number.isFinite(gaps.median) && gaps.median >= 0 : gaps.median === null)
    && sum(rows.map(row => row.clients)) === current.clients
    && sum(rows.map(row => row.sessions)) === current.sessions
    && sum(rows.map(row => row.repeat)) === current.clients - current.frequency[0]
    && (after === null || (isFollowUp(after.absent, previous.clients - overlap)
      && continuityGroups.every(key => isFollowUp(after[key], groups[key].clients))));
}

export function readContinuityReport(body: unknown, start: string, end: string): ContinuityReport | undefined {
  if (!isRecord(body) || !isDateKey(start) || !isDateKey(end) || start > end
    || !isReport(body.report) || body.report.start !== start || body.report.end !== end) return;
  return body.report;
}
