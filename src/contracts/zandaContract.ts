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
  appointment: (id: number) => `${appointmentsApiPath}?id=${id}`,
  client: (id: number, clientId: number) => `${appointmentsApiPath}?id=${id}&client=${clientId}`,
  note: (id: number, clientId: number, noteId: number) =>
    `${appointmentsApiPath}?id=${id}&client=${clientId}&note=${noteId}`,
};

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
