import { validateHeaderValue } from "node:http";
import { getMediaType } from "../http/request-body.ts";
import { isZandaId } from "../../shared/zanda/validation.ts";
import { createRequestCache, type CachePolicy } from "./cache.ts";
import { zandaFailure, type Result, type ZandaFailure } from "./errors.ts";
import { isPage, isResource, type Page, type RecordGuard, type Resource } from "./models.ts";
import { linkedId, zandaTimeZone } from "./values.ts";

const baseUrl = "https://zandaapi.zandahealth.com/api/v1";
const mediaType = "application/vnd.zandaapi+json";
const requestTimeoutMs = 5_000;
const rateWindowMs = 60_000;
const requestsPerWindow = 100;
const linkedRecordConcurrency = 4;

export type ZandaDependencies = {
  apiKey: string | undefined;
  fetch: typeof globalThis.fetch;
};

/** State shared by every read in one dashboard operation. */
export type ReadContext = {
  refresh?: boolean;
  /** A refusal that stops the operation's remaining reads. */
  blocked?: ZandaFailure;
  /** Upstream requests made so far. Cache hits and shared in-flight reads do not count. */
  requests?: number;
};
type ResponseBody<T> = Result<{ body: T }>;

type Endpoint<Raw extends Record<string, unknown>, Model> = {
  path: string;
  accepts: RecordGuard<Raw>;
  normalise: (row: Raw) => Model;
  cache?: CachePolicy;
  reusable?: (row: Raw, query: URLSearchParams) => boolean;
};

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

/** One credential, set of endpoint caches and rolling limit per client. */
export function createZandaTransport({ apiKey, fetch }: ZandaDependencies) {
  const key = isUsableKey(apiKey) ? apiKey : undefined;
  const caches: { clear: () => void }[] = [];
  function clearCache() {
    for (const cache of caches) cache.clear();
  }

  const requestStarts: number[] = [];
  let retryAt = 0;

  /** Reserve one actual upstream call or return the seconds to wait. Cache hits never count. */
  function reserveRequest() {
    const now = Date.now();
    while (requestStarts.length && requestStarts[0] <= now - rateWindowMs) requestStarts.shift();
    if (requestStarts.length >= requestsPerWindow) retryAt = Math.max(retryAt, requestStarts[0] + rateWindowMs);
    if (now < retryAt) return Math.ceil((retryAt - now) / 1000);
    requestStarts.push(now);
    return 0;
  }

  function pauseRequests(seconds?: number) {
    retryAt = Math.max(retryAt, Date.now() + (seconds === undefined ? rateWindowMs : seconds * 1000));
  }

  /** A JSON body makes the request a PATCH. Every other request is a GET. */
  async function fetchJson(url: URL, key: string, patch?: Record<string, unknown>): Promise<ResponseBody<unknown>> {
    const delay = reserveRequest();
    if (delay > 0) return { type: "failed", reason: "rate_limited", retryAfterSeconds: delay };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
    try {
      const response = await fetch(url.href, {
        method: patch ? "PATCH" : "GET",
        ...(patch && { body: JSON.stringify(patch) }),
        headers: {
          ...(patch && { "Content-Type": "application/json" }),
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
        if (failure.reason === "access") clearCache();
        if (failure.reason === "rate_limited") pauseRequests(failure.retryAfterSeconds);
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

  /** The only write supported by this transport. No caller-supplied path or extra profile fields. */
  async function updateClientStatus(context: ReadContext, clientId: number, customStatusId: number) {
    if (context.blocked) return context.blocked;
    if (!key) return zandaFailure("configuration");
    if (!isZandaId(clientId) || !isZandaId(customStatusId)) return zandaFailure("rejected");
    return fetchJson(new URL(`${baseUrl}/client-profiles/clients/${clientId}`), key, { customStatusId });
  }

  /** Only validated raw JSON enters the cache. Each caller gets its own normalised model. */
  function reader<T>(
    policy: CachePolicy | undefined,
    accepts: (body: unknown, idOrSize: number) => body is T,
    reusable: (body: T, query: URLSearchParams) => boolean,
  ) {
    const cache = policy && createRequestCache<ResponseBody<T>>(policy);
    if (cache) caches.push(cache);

    async function read(context: ReadContext, url: URL, idOrSize: number, live = false): Promise<ResponseBody<T>> {
      if (context.blocked) return context.blocked;
      if (!key) return zandaFailure("configuration");
      url.searchParams.sort();
      const load = async (): Promise<ResponseBody<T>> => {
        context.requests = (context.requests ?? 0) + 1;
        const result = await fetchJson(url, key);
        if (result.type === "failed") return result;
        return accepts(result.body, idOrSize)
          ? { type: "loaded", body: result.body }
          : zandaFailure("invalid_response");
      };
      const result = cache && !live
        ? await cache.read(url.href, !!context.refresh, load, value =>
          value.type === "loaded" && !url.searchParams.has("cursor") && reusable(value.body, url.searchParams))
        : await load();
      if (result.type === "failed" && (result.reason === "access" || result.reason === "rate_limited")) {
        context.blocked = result;
      }
      return result;
    }
    return { read, invalidate: (url: URL) => cache?.invalidate(url.href) };
  }

  function record<Raw extends Record<string, unknown>, Model>(endpoint: Endpoint<Raw, Model>) {
    const { read, invalidate } = reader<Resource<Raw>>(
      endpoint.cache,
      (body, id): body is Resource<Raw> => isResource(body, endpoint.accepts, id),
      ({ data }, query) => linkedId(data) !== null && (endpoint.reusable?.(data, query) ?? true),
    );
    const urlFor = (id: number) => new URL(`${baseUrl}/${endpoint.path}/${id}`);

    async function get(context: ReadContext, id: number, live = false): Promise<Result<{ record: Model }>> {
      if (!isZandaId(id)) return zandaFailure("rejected");
      const result = await read(context, urlFor(id), id, live);
      return result.type === "failed" ? result : { type: "loaded", record: endpoint.normalise(result.body.data) };
    }

    /**
     * Unreadable records are left out of the map. Batches stop at a refusal, the deadline or the
     * request allowance. Cache hits leave the allowance for later IDs.
     */
    async function getMany(
      context: ReadContext, ids: readonly (number | null)[], deadline = Infinity, maxRequests = Infinity,
    ) {
      const unique = [...new Set(ids.filter(isZandaId))];
      const records = new Map<number, Model>();
      const limit = (context.requests ?? 0) + maxRequests;
      let start = 0;
      while (start < unique.length && !context.blocked && Date.now() < deadline) {
        const size = Math.min(linkedRecordConcurrency, limit - (context.requests ?? 0));
        if (size <= 0) break;
        await Promise.all(unique.slice(start, start + size).map(async id => {
          const result = await get(context, id);
          if (result.type === "loaded") records.set(id, result.record);
        }));
        start += size;
      }
      return records;
    }

    return { get, getMany, invalidate: (id: number) => invalidate(urlFor(id)) };
  }

  function collection<Raw extends Record<string, unknown>, Model>(endpoint: Endpoint<Raw, Model>) {
    const { read } = reader<Page<Raw>>(
      endpoint.cache,
      (body, size): body is Page<Raw> => isPage(body, endpoint.accepts, size),
      // Cursor walks should never combine snapshots from different loads.
      (page, query) => !page.hasNextPage && page.items.every(({ data }) => endpoint.reusable?.(data, query) ?? true),
    );

    return async (context: ReadContext, filters: Record<string, string>, cursor?: string, pageSize = 100) => {
      const url = new URL(`${baseUrl}/${endpoint.path}`);
      url.search = new URLSearchParams(filters).toString();
      url.searchParams.set("pageSize", String(pageSize));
      if (cursor) url.searchParams.set("cursor", cursor);

      const result = await read(context, url, pageSize);
      if (result.type === "failed") return result;
      const { items, hasNextPage, nextCursor } = result.body;
      const records = items.map(item => endpoint.normalise(item.data));
      return { type: "loaded" as const, records, hasNextPage, nextCursor };
    };
  }

  return { record, collection, updateClientStatus, clearCache };
}

export type ZandaTransport = ReturnType<typeof createZandaTransport>;
