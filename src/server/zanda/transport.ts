import { validateHeaderValue } from "node:http";
import { parseZandaId, type ZandaFailureReason } from "../../contracts/appointmentContract.ts";
import { getMediaType } from "../request-body.ts";

const baseUrl = "https://zandaapi.zandahealth.com/api/v1";
const mediaType = "application/vnd.zandaapi+json";
const requestTimeoutMs = 5_000;
const listPageSize = 100;
const maxListPages = 10;
/** Limit simultaneous requests per resource. This does not enforce a rolling request quota. */
const linkedRecordConcurrency = 4;

/** Zanda interprets and returns local dates and times in this zone. */
export const zandaTimeZone = "Australia/Perth";

export type ZandaDependencies = {
  apiKey: string | undefined;
  fetch: typeof globalThis.fetch;
};

type LinkedResource = "client-profiles" | "invoices" | "appointments";
type Collection = "appointments" | "locations" | "forms" | "notes" | "invoices";
type ZandaResource = Collection | LinkedResource;
export type ZandaRecord = Record<string, unknown>;

export type ZandaFailure =
  | { type: "failed"; reason: "rate_limited"; retryAfterSeconds?: number }
  | { type: "failed"; reason: Exclude<ZandaFailureReason, "rate_limited"> };

type ZandaPage = { items: unknown[]; hasNextPage: boolean; nextCursor: unknown };

export function zandaFailure(reason: Exclude<ZandaFailureReason, "rate_limited">): ZandaFailure {
  return { type: "failed", reason };
}

export function isRecord(value: unknown): value is ZandaRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUsableKey(apiKey: string | undefined): apiKey is string {
  if (!apiKey?.trim()) return false;

  try {
    validateHeaderValue("X-API-Key", apiKey);
    return true;
  } catch {
    return false;
  }
}

function resourceUrl(resource: ZandaResource, id?: number) {
  return new URL(id === undefined ? `${baseUrl}/${resource}` : `${baseUrl}/${resource}/${id}`);
}

function classifyHttpFailure(response: Response): ZandaFailure {
  const { status } = response;
  if (status === 401 || status === 403) return zandaFailure("access");
  if (status === 429) {
    const delay = response.headers.get("retry-after");
    return delay && /^\d+$/.test(delay) && Number.isSafeInteger(Number(delay))
      ? { type: "failed", reason: "rate_limited", retryAfterSeconds: Number(delay) }
      : { type: "failed", reason: "rate_limited" };
  }
  if (status >= 500) return zandaFailure("unavailable");
  return zandaFailure("rejected");
}

function parsePage(body: unknown, requestedSize: number): ZandaPage | null {
  if (!isRecord(body)) return null;

  const { pageSize, hasNextPage, items, nextCursor } = body;
  const size = typeof pageSize === "string" && /^\d+$/.test(pageSize) ? Number(pageSize) : pageSize;
  const isValid = typeof size === "number" && Number.isInteger(size) && size >= 1 && size <= requestedSize
    && typeof hasNextPage === "boolean"
    && Array.isArray(items) && items.length <= size;
  return isValid ? { items, hasNextPage, nextCursor } : null;
}

/**
 * One transport per operation. Parallel profile and invoice lookups share a stop flag, never
 * carried over to the next dashboard request. Provider errors stay inside the transport.
 */
export function createZandaTransport({ apiKey, fetch }: ZandaDependencies) {
  let blocked: ZandaFailure | undefined;

  async function getJson(url: URL): Promise<{ type: "loaded"; body: unknown } | ZandaFailure> {
    if (blocked) return blocked;
    if (!isUsableKey(apiKey)) return zandaFailure("configuration");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
    try {
      const response = await fetch(url.href, {
        method: "GET",
        headers: {
          Accept: mediaType,
          "X-API-Key": apiKey,
          "X-Time-Zone": zandaTimeZone,
        },
        cache: "no-store",
        redirect: "manual",
        signal: controller.signal,
      });

      if (response.status !== 200) {
        const failure = classifyHttpFailure(response);
        if (failure.reason === "access" || failure.reason === "rate_limited") blocked = failure;
        return failure;
      }
      if (getMediaType(response.headers.get("content-type") ?? "") !== mediaType) {
        return zandaFailure("invalid_response");
      }

      return { type: "loaded", body: await response.json() };
    } catch (error) {
      if (controller.signal.aborted) return zandaFailure("timeout");
      if (error instanceof SyntaxError) return zandaFailure("invalid_response");
      return zandaFailure("unavailable");
    } finally {
      clearTimeout(timer);
      // Stop any unread response body without decoding or logging provider errors.
      controller.abort();
    }
  }

  async function getRecord(
    resource: "notes" | LinkedResource,
    id: number,
  ): Promise<{ type: "loaded"; record: ZandaRecord } | ZandaFailure> {
    const result = await getJson(resourceUrl(resource, id));
    if (result.type === "failed") return result;

    const record = isRecord(result.body) ? result.body.data : undefined;
    // Some linked records omit the ID. Never accept a conflicting one.
    if (!isRecord(record) || (record.id !== undefined && parseZandaId(record.id) !== id)) {
      return zandaFailure("invalid_response");
    }
    return { type: "loaded", record };
  }

  async function getPage(
    resource: Collection,
    pageSize: number,
    { cursor, filters = {} }: { cursor?: string; filters?: Record<string, string> } = {},
  ): Promise<{ type: "loaded"; page: ZandaPage } | ZandaFailure> {
    const url = resourceUrl(resource);
    url.search = new URLSearchParams(filters).toString();
    url.searchParams.set("pageSize", String(pageSize));
    if (cursor) url.searchParams.set("cursor", cursor);

    const result = await getJson(url);
    if (result.type === "failed") return result;

    const page = parsePage(result.body, pageSize);
    return page ? { type: "loaded", page } : zandaFailure("invalid_response");
  }

  /** Reads every page of a filtered list. An incomplete list is a failure, never a shorter result. */
  async function listRecords(
    resource: "appointments",
    filters: Record<string, string>,
  ): Promise<{ type: "loaded"; records: ZandaRecord[] } | ZandaFailure> {
    const records: ZandaRecord[] = [];
    const seenCursors = new Set<string>();
    let cursor: string | undefined;

    for (let pageCount = 0; pageCount < maxListPages; pageCount += 1) {
      const result = await getPage(resource, listPageSize, { cursor, filters });
      if (result.type === "failed") return result;

      const { items, hasNextPage, nextCursor } = result.page;
      for (const item of items) {
        if (!isRecord(item) || !isRecord(item.data)) return zandaFailure("invalid_response");
        records.push(item.data);
      }
      if (!hasNextPage) return { type: "loaded", records };

      if (typeof nextCursor !== "string" || !nextCursor.trim() || seenCursors.has(nextCursor)) {
        return zandaFailure("invalid_response");
      }
      seenCursors.add(nextCursor);
      cursor = nextCursor;
    }
    return zandaFailure("page_limit");
  }

  /**
   * Read each link once and keep only the fields this operation needs. Unreadable records stay
   * out of the map. Already running requests may finish after an access or rate-limit failure.
   */
  async function getLinkedRecords<Item>(
    resource: LinkedResource,
    ids: readonly (number | null)[],
    project: (record: ZandaRecord) => Item,
  ) {
    const uniqueIds = [...new Set(ids.filter(id => id !== null))];
    const records = new Map<number, Item>();

    for (let start = 0; start < uniqueIds.length && !blocked; start += linkedRecordConcurrency) {
      const batch = uniqueIds.slice(start, start + linkedRecordConcurrency);
      await Promise.all(batch.map(async (id) => {
        const result = await getRecord(resource, id);
        if (result.type === "loaded") records.set(id, project(result.record));
      }));
    }
    return records;
  }

  return { getLinkedRecords, getPage, getRecord, listRecords };
}

export type ZandaTransport = ReturnType<typeof createZandaTransport>;
