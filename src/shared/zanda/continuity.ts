import { isDateKey } from "../dates.ts";
import { isCount, isRecord } from "./validation.ts";

export const initialFlag = "Initial Appointment";
export const initialWindowDays = 28;
export const continuityGroups = ["continuing", "first", "returning", "unknown"] as const;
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

export type GroupTotals = { clients: number; sessions: number; repeat: number; flagged: number };
export type FollowUp = { attended: number; booked: number; unresolved: number; none: number };
export type ContinuityReport = {
  start: string;
  end: string;
  current: ContinuityPeriod;
  previous: ContinuityPeriod;
  groups: Record<ContinuityGroup, GroupTotals>;
  /** Sessions are paired across both periods, with the later session in the selected one. */
  gaps: { median: number | null; counts: Distribution };
  /** The flagged subset overlaps the history groups. Absent means previous period only. */
  after: Record<ContinuityGroup | "absent" | "flagged", FollowUp> | null;
};
export type ContinuityResponse = { report: ContinuityReport };

function isDistribution(value: unknown): value is Distribution {
  return Array.isArray(value) && value.length === 5 && value.every(isCount);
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
  return isCount(clients) && isCount(sessions) && isCount(value.unlinked)
    && isInitials(initials) && initials.total <= clients && isDistribution(frequency)
    && frequency.reduce((sum, n) => sum + n, 0) === clients
    && frequency.reduce((sum, n, i) => sum + n * (i + 1), 0) <= sessions;
}

function isGroup(value: unknown): value is GroupTotals {
  return isRecord(value) && isCount(value.clients) && isCount(value.sessions)
    && isCount(value.repeat) && isCount(value.flagged) && value.repeat <= value.clients
    && value.flagged <= value.clients && value.sessions >= value.clients + value.repeat;
}

function isFollowUp(value: unknown, clients: number) {
  return isRecord(value) && isCount(value.attended) && isCount(value.booked) && isCount(value.unresolved)
    && isCount(value.none) && value.attended + value.booked + value.unresolved + value.none === clients;
}

function isReport(report: unknown): report is ContinuityReport {
  if (!isRecord(report)) return false;
  const { current, previous, groups, gaps, after } = report;
  if (!isPeriod(current) || !isPeriod(previous) || !isRecord(groups) || !isRecord(gaps)
    || !isDistribution(gaps.counts) || (after !== null && !isRecord(after))) return false;
  const rows = continuityGroups.map(key => groups[key]);
  if (!rows.every(isGroup) || !isGroup(groups.continuing)) return false;
  const overlap = groups.continuing.clients;
  const intervals = current.sessions - current.clients + overlap;
  return overlap <= previous.clients && gaps.counts.reduce((sum, n) => sum + n, 0) === intervals
    && (intervals ? typeof gaps.median === "number" && Number.isFinite(gaps.median) && gaps.median >= 0 : gaps.median === null)
    && rows.reduce((sum, row) => sum + row.clients, 0) === current.clients
    && rows.reduce((sum, row) => sum + row.sessions, 0) === current.sessions
    && rows.reduce((sum, row) => sum + row.repeat, 0) === current.clients - current.frequency[0]
    && rows.reduce((sum, row) => sum + row.flagged, 0) === current.initials.total
    && (after === null || (isFollowUp(after.absent, previous.clients - overlap) && isFollowUp(after.flagged, current.initials.total)
      && continuityGroups.every((key, i) => isFollowUp(after[key], rows[i].clients))));
}

export function readContinuityReport(body: unknown, start: string, end: string): ContinuityReport | undefined {
  if (!isRecord(body) || !isDateKey(start) || !isDateKey(end) || start > end
    || !isReport(body.report) || body.report.start !== start || body.report.end !== end) return;
  return body.report;
}
