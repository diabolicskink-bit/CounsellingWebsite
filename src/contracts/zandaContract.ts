import type { AppointmentRequest, AppointmentResponse, ReviewResponse, UpcomingResponse } from "./appointmentContract.ts";
import type { BillingBatch, BillingRequest, OutstandingSummary } from "./billingContract.ts";
import type { ClientFileRequest, ClientFileResponse, ClientNoteRequest, ClientNoteResponse } from "./clientContract.ts";

export type AppointmentsApiRequest =
  | { type: "upcoming" }
  | { type: "review" }
  | { type: "outstanding" }
  | ({ type: "billing" } & BillingRequest)
  | ({ type: "appointment" } & AppointmentRequest)
  | ({ type: "client" } & ClientFileRequest)
  | ({ type: "note" } & ClientNoteRequest);

export type AppointmentsApiResponse =
  | UpcomingResponse | ReviewResponse | OutstandingSummary | BillingBatch
  | AppointmentResponse | ClientFileResponse | ClientNoteResponse;

/** Shared request, error and value contracts for the private Zanda dashboard. */
export const appointmentsApiPath = "/api/analytics/appointments";
export const zandaRefreshHeader = "x-zanda-refresh";
export const billingCursorHeader = "x-billing-cursor";

/** The request for each dashboard view. The handler accepts exactly these query shapes. */
export const appointmentsApiUrls = {
  upcoming: appointmentsApiPath,
  review: `${appointmentsApiPath}?review=1`,
  outstanding: `${appointmentsApiPath}?outstanding=1`,
  billing: `${appointmentsApiPath}?billing=1`,
  appointment: ({ appointmentId }: AppointmentRequest) => `${appointmentsApiPath}?id=${appointmentId}`,
  client: ({ appointmentId, clientId }: ClientFileRequest) =>
    `${appointmentsApiPath}?id=${appointmentId}&client=${clientId}`,
  note: ({ appointmentId, clientId, noteId }: ClientNoteRequest) =>
    `${appointmentsApiPath}?id=${appointmentId}&client=${clientId}&note=${noteId}`,
};

export function isBillingCursor(value: unknown): value is string {
  return typeof value === "string" && /^[!-~]{1,4096}$/.test(value);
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
    case "review":
      return query.review === "1" ? { type: "review" } : null;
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

/** Zanda IDs are positive 32-bit integers, given as numbers or as digit strings. */
export function parseZandaId(value: unknown): number | null {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : value;
  return typeof id === "number" && Number.isInteger(id) && id > 0 && id <= 2_147_483_647 ? id : null;
}

/** An ID that is already a number, as the server returns them. */
export function isZandaId(value: unknown): value is number {
  return typeof value === "number" && parseZandaId(value) === value;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isNullableString(value: unknown) {
  return value === null || typeof value === "string";
}

export function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** Dashboard times are minute precision. Raw Zanda times may also have seconds. */
export function isAppointmentTime(value: unknown): value is string {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}
