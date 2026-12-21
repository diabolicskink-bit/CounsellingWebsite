import { isDateKey } from "../dates.ts";

export function isBillingCursor(value: unknown): value is string {
  return typeof value === "string" && /^[!-~]{1,4096}$/.test(value);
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

export function isNullableId(value: unknown) {
  return value === null || isZandaId(value);
}

export function isNullableDate(value: unknown) {
  return value === null || isDateKey(value);
}

export function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** Dashboard times are minute precision. Raw Zanda times may also have seconds. */
export function isAppointmentTime(value: unknown): value is string {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}
