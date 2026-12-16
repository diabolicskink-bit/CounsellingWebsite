import { validateHeaderValue } from "node:http";
import { getMediaType } from "../request-body.ts";
import { zandaFailure, type Page, type Resource, type ResponseBody, type ZandaFailure } from "./contracts.ts";
import { createZandaEndpoints, type Endpoint } from "./endpoints.ts";
import { zandaTimeZone, type ZandaRecord } from "./records.ts";

const baseUrl = "https://zandaapi.zandahealth.com/api/v1";
const mediaType = "application/vnd.zandaapi+json";
const requestTimeoutMs = 5_000;
const rateWindowMs = 60_000;
const requestsPerWindow = 100;
const listPageSize = 100;
const maxListPages = 10;
const linkedRecordConcurrency = 4;

export type ZandaDependencies = {
  apiKey: string | undefined;
  fetch: typeof globalThis.fetch;
};

/** One credential per client. Other server instances can consume the same Zanda allowance. */
export function createZandaConnection({ apiKey, fetch }: ZandaDependencies) {
  const starts: number[] = [];
  let retryAt = 0;

  /** Reserve one actual upstream call or return the seconds to wait. Cache hits never count. */
  function reserveRequest() {
    const now = Date.now();
    while (starts.length && starts[0] <= now - rateWindowMs) starts.shift();
    if (starts.length >= requestsPerWindow) retryAt = Math.max(retryAt, starts[0] + rateWindowMs);
    if (now < retryAt) return Math.ceil((retryAt - now) / 1000);
    starts.push(now);
    return 0;
  }

  function pause(seconds?: number) {
    retryAt = Math.max(retryAt, Date.now() + (seconds === undefined ? rateWindowMs : seconds * 1000));
  }

  return { apiKey: isUsableKey(apiKey) ? apiKey : undefined, fetch, endpoints: createZandaEndpoints(), reserveRequest, pause };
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

/**
 * Each operation stops its own linked lookups on refusal. All operations using this
 * credential share the provider's cooldown, including manual refreshes.
 */
export function createZandaTransport(
  connection: ReturnType<typeof createZandaConnection>,
  mode: "normal" | "refresh" | "bypass" = "normal",
) {
  const { apiKey, fetch, endpoints } = connection;
  let blocked: ZandaFailure | undefined;

  async function fetchJson(url: URL, key: string): Promise<ResponseBody<unknown>> {
    const delay = connection.reserveRequest();
    if (delay > 0) return { type: "failed", reason: "rate_limited", retryAfterSeconds: delay };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
    try {
      const response = await fetch(url.href, {
        method: "GET",
        headers: {
          Accept: mediaType,
          "X-API-Key": key,
          "X-Time-Zone": zandaTimeZone,
        },
        cache: "no-store",
        redirect: "manual",
        signal: controller.signal,
      });

      if (response.status !== 200) {
        const failure = classifyHttpFailure(response);
        if (failure.reason === "access") endpoints.clear();
        if (failure.reason === "rate_limited") connection.pause(failure.retryAfterSeconds);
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

  async function request<T>(endpoint: Endpoint<T>, url: URL, idOrSize: number): Promise<ResponseBody<T>> {
    if (blocked) return blocked;
    if (!apiKey) return zandaFailure("configuration");
    url.searchParams.sort();
    const load = async (): Promise<ResponseBody<T>> => {
      const result = await fetchJson(url, apiKey);
      if (result.type === "failed") return result;
      return endpoint.accepts(result.body, idOrSize)
        ? { type: "loaded", body: result.body }
        : zandaFailure("invalid_response");
    };
    const cache = mode === "bypass" ? undefined : endpoint.cache;
    const retain = (value: ResponseBody<T>) =>
      value.type === "loaded" && !url.searchParams.has("cursor") && endpoint.reusable(value.body);
    const result = cache
      ? await cache.read(url.href, mode === "refresh", load, retain)
      : await load();
    // Every operation sharing a pending read must observe the same stop signal.
    if (result.type === "failed" && (result.reason === "access" || result.reason === "rate_limited")) blocked = result;
    return result;
  }

  async function getRecord<T extends ZandaRecord>(endpoint: Endpoint<Resource<T>>, id: number) {
    const result = await request(endpoint, new URL(`${baseUrl}/${endpoint.path}/${id}`), id);
    return result.type === "failed" ? result : { type: "loaded" as const, record: result.body.data };
  }

  async function getPage<T extends ZandaRecord>(
    endpoint: Endpoint<Page<T>>,
    pageSize: number,
    filters: Record<string, string> = {},
    cursor?: string,
  ) {
    const url = new URL(`${baseUrl}/${endpoint.path}`);
    url.search = new URLSearchParams(filters).toString();
    url.searchParams.set("pageSize", String(pageSize));
    if (cursor) url.searchParams.set("cursor", cursor);

    const result = await request(endpoint, url, pageSize);
    if (result.type === "failed") return result;
    const { items, hasNextPage, nextCursor } = result.body;
    return { type: "loaded" as const, records: items.map(item => item.data), hasNextPage, nextCursor };
  }

  /** Lists must be complete unless the caller explicitly supports resuming a bounded batch. */
  async function listRecords<T extends ZandaRecord>(
    endpoint: Endpoint<Page<T>>,
    filters: Record<string, string>,
    batch?: { maxPages: number; cursor?: string; acceptsCursor: (value: string) => boolean },
  ) {
    let cursor = batch?.cursor;
    const seen = new Set<string>();
    const records: T[] = [];
    const limit = batch?.maxPages ?? maxListPages;
    for (let page = 0; page < limit; page++) {
      if (cursor) seen.add(cursor);
      const result = await getPage(endpoint, listPageSize, filters, cursor);
      if (result.type === "failed") return result;
      records.push(...result.records);
      if (!result.hasNextPage) return { type: "loaded" as const, records, nextCursor: null };

      const next = result.nextCursor;
      if (typeof next !== "string" || !next.trim() || seen.has(next) || (batch && !batch.acceptsCursor(next))) {
        return zandaFailure("invalid_response");
      }
      cursor = next;
    }
    return batch && cursor ? { type: "loaded" as const, records, nextCursor: cursor } : zandaFailure("page_limit");
  }

  /**
   * Read each link once and keep only the fields this operation needs. Unreadable records stay
   * out of the map. Already running requests may finish after an access or rate-limit failure.
   */
  async function getLinkedRecords<T extends ZandaRecord, Item>(
    endpoint: Endpoint<Resource<T>>,
    ids: readonly (number | null)[],
    project: (record: T) => Item,
  ) {
    const uniqueIds = [...new Set(ids.filter(id => id !== null))];
    const records = new Map<number, Item>();

    for (let start = 0; start < uniqueIds.length && !blocked; start += linkedRecordConcurrency) {
      const batch = uniqueIds.slice(start, start + linkedRecordConcurrency);
      await Promise.all(batch.map(async (id) => {
        const result = await getRecord(endpoint, id);
        if (result.type === "loaded") records.set(id, project(result.record));
      }));
    }
    return records;
  }

  return { endpoints, getLinkedRecords, getPage, getRecord, listRecords };
}

export type ZandaTransport = ReturnType<typeof createZandaTransport>;
