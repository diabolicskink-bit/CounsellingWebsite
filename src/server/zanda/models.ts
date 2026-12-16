import { isRecord, parseZandaId } from "../../contracts/zandaContract.ts";

// These guards narrow the original JSON. Only fields used by the integration are described.
export type RecordGuard<T extends Record<string, unknown>> = (record: Record<string, unknown>) => record is T;
export type Resource<T> = { data: T };
export type Page<T> = {
  items: Resource<T>[];
  pageSize: number | string;
  hasNextPage: boolean;
  nextCursor?: unknown;
};

export function isResource<T extends Record<string, unknown>>(
  body: unknown, accepts: RecordGuard<T>, id?: number,
): body is Resource<T> {
  if (!isRecord(body) || !isRecord(body.data)) return false;
  // Some linked records omit the ID. Never accept a conflicting one.
  return (id === undefined || body.data.id === undefined || parseZandaId(body.data.id) === id)
    && accepts(body.data);
}

export function isPage<T extends Record<string, unknown>>(
  body: unknown, accepts: RecordGuard<T>, requestedSize: number,
): body is Page<T> {
  if (!isRecord(body)) return false;
  const { pageSize, hasNextPage, items } = body;
  const size = typeof pageSize === "string" && /^\d+$/.test(pageSize) ? Number(pageSize) : pageSize;
  return typeof size === "number" && Number.isInteger(size) && size >= 1 && size <= requestedSize
    && typeof hasNextPage === "boolean" && Array.isArray(items) && items.length <= size
    && items.every(item => isResource(item, accepts));
}

export type DateRange = { since: string; until: string };
export type PageResult<T> = { records: T[]; nextCursor: string | null };
