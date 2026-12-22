import { getPerthDateKey, isDateKey, shiftDateKey } from "../dates.ts";
import { practicePeriod, type PracticePeriod } from "../practicePeriod.ts";
import { scheduleWeek, type AppointmentRequest, type AppointmentResponse, type PersonalResponse, type ReviewResponse, type UpcomingResponse } from "./appointments.ts";
import type { BillingBatch, BillingRequest, OutstandingSummary } from "./billing.ts";
import type { ClientFileRequest, ClientFileResponse, ClientNoteRequest, ClientNoteResponse } from "./client.ts";
import type { ContinuityResponse } from "./continuity.ts";
import { maxHistoryMonths, type ContinuityHistoryResponse, type HistoryPeriod } from "./continuityHistory.ts";
import type { CaseloadSummary, CurrentContinuityResponse } from "./currentContinuity.ts";
import type { PracticeResponse } from "./practiceReport.ts";
import { isBillingCursor, isRecord, parseZandaId } from "./validation.ts";

export type AppointmentsApiRequest =
  | { type: "upcoming" | "personal"; week?: { since: string; until: string } }
  | { type: "review" }
  | { type: "practice"; period: PracticePeriod }
  | { type: "continuity"; period: HistoryPeriod }
  | { type: "currentContinuity" }
  | { type: "caseloadSummary" }
  | { type: "continuityHistory"; period: HistoryPeriod }
  | { type: "outstanding" }
  | ({ type: "billing" } & BillingRequest)
  | ({ type: "appointment" } & AppointmentRequest)
  | ({ type: "client" } & ClientFileRequest)
  | ({ type: "note" } & ClientNoteRequest);

export type AppointmentsApiResponse =
  | UpcomingResponse | PersonalResponse | ReviewResponse | PracticeResponse | ContinuityResponse | OutstandingSummary | BillingBatch
  | CurrentContinuityResponse | { report: CaseloadSummary } | ContinuityHistoryResponse
  | AppointmentResponse | ClientFileResponse | ClientNoteResponse;

/** Request paths and headers for the private Zanda dashboard. */
export const appointmentsApiPath = "/api/analytics/appointments";
export const zandaRefreshHeader = "x-zanda-refresh";
export const billingCursorHeader = "x-billing-cursor";
/** Development only. Vite keeps a timing trace for a continuity request carrying this header. */
export const continuityTrace = { header: "x-continuity-trace", query: "continuityTrace" } as const;

/** The request for each dashboard view. The handler accepts exactly these query shapes. */
export const appointmentsApiUrls = {
  upcoming: appointmentsApiPath,
  personal: `${appointmentsApiPath}?personal=1`,
  week: (start: string) => `${appointmentsApiPath}?week=${start}`,
  personalWeek: (start: string) => `${appointmentsApiPath}?personal=1&week=${start}`,
  review: `${appointmentsApiPath}?review=1`,
  practice: ({ start, end }: PracticePeriod) => `${appointmentsApiPath}?practice=1&start=${start}&end=${end}`,
  continuity: ({ start, end }: HistoryPeriod) => `${appointmentsApiPath}?continuity=retention&start=${start}&end=${end}`,
  currentContinuity: `${appointmentsApiPath}?continuity=current`,
  caseloadSummary: `${appointmentsApiPath}?continuity=overview`,
  continuityHistory: ({ start, end }: HistoryPeriod) =>
    `${appointmentsApiPath}?continuity=history&start=${start}&end=${end}`,
  outstanding: `${appointmentsApiPath}?outstanding=1`,
  billing: `${appointmentsApiPath}?billing=1`,
  appointment: ({ appointmentId }: AppointmentRequest) => `${appointmentsApiPath}?id=${appointmentId}`,
  client: ({ appointmentId, clientId }: ClientFileRequest) =>
    `${appointmentsApiPath}?id=${appointmentId}&client=${clientId}`,
  note: ({ appointmentId, clientId, noteId }: ClientNoteRequest) =>
    `${appointmentsApiPath}?id=${appointmentId}&client=${clientId}&note=${noteId}`,
};

/** Up to `maxHistoryMonths` calendar months. The current month stops at the end of yesterday in Perth. */
export function historyPeriod(start: unknown, end: unknown, today: string): HistoryPeriod | null {
  if (!isDateKey(start) || !isDateKey(end) || !start.endsWith("-01") || start > end || end >= today) return null;
  const next = shiftDateKey(end, 1);
  if (next !== today && !next.endsWith("-01")) return null;
  const monthNumber = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
  return monthNumber(end) - monthNumber(start) < maxHistoryMonths ? { start, end } : null;
}

/**
 * Each view has one exact query shape, matching `appointmentsApiUrls`. A billing continuation
 * carries its cursor in a header. Client membership is checked against Zanda, not here.
 */
export function readAppointmentsRequest(
  query: Record<string, unknown> = {}, cursor?: unknown,
): AppointmentsApiRequest | null {
  const keys = Object.keys(query).sort().join("&");
  if (cursor !== undefined && keys !== "billing") return null;

  switch (keys) {
    case "":
      return { type: "upcoming" };
    case "personal":
      return query.personal === "1" ? { type: "personal" } : null;
    case "week":
    case "personal&week": {
      const week = scheduleWeek(query.week, getPerthDateKey());
      if (!week || (keys === "personal&week" && query.personal !== "1")) return null;
      return { type: keys === "week" ? "upcoming" : "personal", week };
    }
    case "review":
      return query.review === "1" ? { type: "review" } : null;
    case "continuity":
      if (query.continuity === "overview") return { type: "caseloadSummary" };
      return query.continuity === "current" ? { type: "currentContinuity" } : null;
    case "continuity&end&start": {
      const period = historyPeriod(query.start, query.end, getPerthDateKey());
      if (!period) return null;
      if (query.continuity === "history") return { type: "continuityHistory", period };
      return query.continuity === "retention" ? { type: "continuity", period } : null;
    }
    case "end&practice&start": {
      const period = practicePeriod(query.start, query.end, getPerthDateKey());
      return query.practice === "1" && period ? { type: "practice", period } : null;
    }
    case "outstanding":
      return query.outstanding === "1" ? { type: "outstanding" } : null;
    case "billing":
      if (query.billing !== "1") return null;
      if (cursor === undefined) return { type: "billing" };
      return isBillingCursor(cursor) ? { type: "billing", cursor } : null;
    case "id": {
      const id = parseZandaId(query.id);
      return id ? { type: "appointment", appointmentId: id } : null;
    }
    case "client&id": {
      const id = parseZandaId(query.id);
      const clientId = parseZandaId(query.client);
      return id && clientId ? { type: "client", appointmentId: id, clientId } : null;
    }
    case "client&id&note": {
      const id = parseZandaId(query.id);
      const clientId = parseZandaId(query.client);
      const noteId = parseZandaId(query.note);
      return id && clientId && noteId ? { type: "note", appointmentId: id, clientId, noteId } : null;
    }
    default:
      return null;
  }
}

const zandaFailureReasons = [
  "configuration",
  "access",
  "rate_limited",
  "timeout",
  "unavailable",
  "rejected",
  "invalid_response",
  "page_limit",
] as const;

export type ZandaFailureReason = (typeof zandaFailureReasons)[number];
export type AppointmentsApiFailure = { error: string; reason?: ZandaFailureReason };

export function readAppointmentsFailureReason(body: unknown): ZandaFailureReason | null {
  const reason = isRecord(body) ? body.reason : undefined;
  return zandaFailureReasons.find((known) => known === reason) ?? null;
}
