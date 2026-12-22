import { timingSafeEqual } from "node:crypto";
import { getHeader } from "./request-origin.ts";

export function isCronAuthorized(
  request: { headers?: Record<string, string | string[] | undefined> },
  secret: string,
) {
  const supplied = Buffer.from(getHeader(request, "authorization"));
  const expected = Buffer.from(`Bearer ${secret}`);
  return !!secret.trim() && supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
