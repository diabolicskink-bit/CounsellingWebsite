import { zandaFailure, type Result } from "./errors.ts";
import type { PageResult } from "./models.ts";

type Batch = { maxPages: number; cursor?: string; acceptsCursor: (value: string) => boolean };

/** A complete list or, for resumable reads, a bounded batch with a validated continuation. */
export async function listPages<T>(
  read: (cursor?: string) => Promise<Result<{ records: T[]; hasNextPage: boolean; nextCursor: unknown }>>,
  batch?: Batch,
): Promise<Result<PageResult<T>>> {
  if (batch?.cursor !== undefined && !batch.acceptsCursor(batch.cursor)) return zandaFailure("rejected");
  let cursor = batch?.cursor;
  const seen = new Set<string>();
  const records: T[] = [];
  const limit = batch?.maxPages ?? 10;
  for (let page = 0; page < limit; page++) {
    if (cursor) seen.add(cursor);
    const result = await read(cursor);
    if (result.type === "failed") return result;
    records.push(...result.records);
    if (!result.hasNextPage) return { type: "loaded", records, nextCursor: null };

    const next = result.nextCursor;
    if (typeof next !== "string" || !next.trim() || seen.has(next) || (batch && !batch.acceptsCursor(next))) {
      return zandaFailure("invalid_response");
    }
    cursor = next;
  }
  return batch && cursor ? { type: "loaded", records, nextCursor: cursor } : zandaFailure("page_limit");
}
