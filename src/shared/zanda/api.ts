import type { AppointmentRequest, AppointmentResponse, PersonalResponse, ReviewResponse, UpcomingResponse } from "./appointments.ts";
import type { BillingBatch, BillingRequest, OutstandingSummary } from "./billing.ts";
import type { ClientFileRequest, ClientFileResponse, ClientNoteRequest, ClientNoteResponse } from "./client.ts";
import { isBillingCursor, isRecord, parseZandaId } from "./validation.ts";
import { getPerthDateKey } from "../dates.ts";
import { practicePeriod, type PracticePeriod } from "../practicePeriod.ts";
import type { PracticeResponse } from "./practiceReport.ts";
import type { ContinuityResponse } from "./continuity.ts";

export type AppointmentsApiRequest =
  | { type: "upcoming" }
  | { type: "personal" }
  | { type: "review" }
  | { type: "practice"; period: PracticePeriod }
  | { type: "continuity"; period: PracticePeriod }
  | { type: "outstanding" }
  | ({ type: "billing" } & BillingRequest)
  | ({ type: "appointment" } & AppointmentRequest)
  | ({ type: "client" } & ClientFileRequest)
  | ({ type: "note" } & ClientNoteRequest);

export type AppointmentsApiResponse =
  | UpcomingResponse | PersonalResponse | ReviewResponse | PracticeResponse | ContinuityResponse | OutstandingSummary | BillingBatch
  | AppointmentResponse | ClientFileResponse | ClientNoteResponse;

/** Request paths and headers for the private Zanda dashboard. */
export const appointmentsApiPath = "/api/analytics/appointments";
export const zandaRefreshHeader = "x-zanda-refresh";
export const billingCursorHeader = "x-billing-cursor";

/** The request for each dashboard view. The handler accepts exactly these query shapes. */
export const appointmentsApiUrls = {
  upcoming: appointmentsApiPath,
  personal: `${appointmentsApiPath}?personal=1`,
  review: `${appointmentsApiPath}?review=1`,
  practice: ({ start, end }: PracticePeriod) => `${appointmentsApiPath}?practice=1&start=${start}&end=${end}`,
  continuity: ({ start, end }: PracticePeriod) => `${appointmentsApiPath}?continuity=1&start=${start}&end=${end}`,
  outstanding: `${appointmentsApiPath}?outstanding=1`,
  billing: `${appointmentsApiPath}?billing=1`,
  appointment: ({ appointmentId }: AppointmentRequest) => `${appointmentsApiPath}?id=${appointmentId}`,
  client: ({ appointmentId, clientId }: ClientFileRequest) =>
    `${appointmentsApiPath}?id=${appointmentId}&client=${clientId}`,
  note: ({ appointmentId, clientId, noteId }: ClientNoteRequest) =>
    `${appointmentsApiPath}?id=${appointmentId}&client=${clientId}&note=${noteId}`,
};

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
    case "review":
      return query.review === "1" ? { type: "review" } : null;
    case "continuity&end&start":
    case "end&practice&start": {
      const period = practicePeriod(query.start, query.end, getPerthDateKey());
      const type = keys === "continuity&end&start" ? "continuity" : "practice";
      return query[type] === "1" && period ? { type, period } : null;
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
