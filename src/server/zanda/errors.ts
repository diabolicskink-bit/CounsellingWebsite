import type { ZandaFailureReason } from "../../contracts/zandaContract.ts";

export type ZandaFailure =
  | { type: "failed"; reason: "rate_limited"; retryAfterSeconds?: number }
  | { type: "failed"; reason: Exclude<ZandaFailureReason, "rate_limited"> };

export type Result<T> = ({ type: "loaded" } & T) | ZandaFailure;

export function zandaFailure(reason: Exclude<ZandaFailureReason, "rate_limited">): ZandaFailure {
  return { type: "failed", reason };
}
