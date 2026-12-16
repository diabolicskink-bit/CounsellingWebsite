import { validateHeaderValue } from "node:http";
import { getMediaType } from "../request-body.ts";

const baseUrl = "https://zandaapi.zandahealth.com/api/v1";
const mediaType = "application/vnd.zandaapi+json";
const timeoutMs = 5_000;
const maxFlagPages = 10;

type ZandaDependencies = {
  apiKey: string | undefined;
  fetch: typeof globalThis.fetch;
};

type ZandaFailure =
  | { type: "failed"; reason: "rate_limited"; retryAfterSeconds?: number }
  | {
      type: "failed";
      reason: "configuration" | "access" | "timeout" | "unavailable" | "rejected" | "invalid_response";
    };

export type ZandaConnectionResult = { type: "connected" } | ZandaFailure;

export type AppointmentFlag = {
  name: string;
  id: string | number | null;
  colour: string | null;
  isActive: boolean;
};

type FlagListResult =
  | { type: "loaded"; flags: AppointmentFlag[] }
  | { type: "failed"; reason: "page_limit" }
  | ZandaFailure;

type Page = { type: "page"; items: unknown[]; hasNextPage: boolean; nextCursor: unknown };
const invalidResponse = { type: "failed", reason: "invalid_response" } as const;

function isUsableKey(value: string | undefined): value is string {
  if (!value?.trim()) return false;

  try {
    validateHeaderValue("X-API-Key", value);
    return true;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePage(value: unknown, requestedSize: number): Page | ZandaFailure {
  if (!isRecord(value)) return invalidResponse;

  const { pageSize, hasNextPage, items, nextCursor } = value;
  const size = typeof pageSize === "string" && /^\d+$/.test(pageSize) ? Number(pageSize) : pageSize;
  if (
    typeof size !== "number" || !Number.isInteger(size) || size < 1 || size > requestedSize
    || typeof hasNextPage !== "boolean"
    || !Array.isArray(items)
    || items.length > size
  ) return invalidResponse;

  return { type: "page", items, hasNextPage, nextCursor };
}

function isLocation(item: unknown): boolean {
  if (!isRecord(item) || !isRecord(item.data)) return false;

  const { name, serviceModality, isActive } = item.data;
  return typeof name === "string" && typeof serviceModality === "string" && typeof isActive === "boolean";
}

function classifyHttpFailure(response: Response): ZandaFailure {
  const { status } = response;
  if (status === 401 || status === 403) return { type: "failed", reason: "access" };
  if (status === 429) {
    const delay = response.headers.get("retry-after");
    if (delay && /^\d+$/.test(delay) && Number.isSafeInteger(Number(delay))) {
      return { type: "failed", reason: "rate_limited", retryAfterSeconds: Number(delay) };
    }
    return { type: "failed", reason: "rate_limited" };
  }
  if (status >= 500) return { type: "failed", reason: "unavailable" };
  return { type: "failed", reason: "rejected" };
}

export function createZandaClient({ apiKey, fetch }: ZandaDependencies) {
  async function getPage(
    resource: "locations" | "appointment-flags",
    pageSize: number,
    cursor?: string,
  ): Promise<Page | ZandaFailure> {
    if (!isUsableKey(apiKey)) return { type: "failed", reason: "configuration" };

    const url = new URL(`${baseUrl}/${resource}`);
    url.searchParams.set("pageSize", String(pageSize));
    if (cursor) url.searchParams.set("cursor", cursor);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url.href, {
        method: "GET",
        headers: {
          Accept: mediaType,
          "X-API-Key": apiKey,
          "X-Time-Zone": "Australia/Perth",
        },
        cache: "no-store",
        redirect: "manual",
        signal: controller.signal,
      });

      if (response.status !== 200) return classifyHttpFailure(response);
      if (getMediaType(response.headers.get("content-type") ?? "") !== mediaType) return invalidResponse;

      return parsePage(await response.json(), pageSize);
    } catch (error) {
      if (controller.signal.aborted) return { type: "failed", reason: "timeout" };
      if (error instanceof SyntaxError) return invalidResponse;
      return { type: "failed", reason: "unavailable" };
    } finally {
      clearTimeout(timer);
      // Stop any unread response body without decoding or logging provider errors.
      controller.abort();
    }
  }

  return {
    async checkConnection(): Promise<ZandaConnectionResult> {
      const page = await getPage("locations", 1);
      if (page.type === "failed") return page;
      return page.items.every(isLocation) ? { type: "connected" } : invalidResponse;
    },

    async listAppointmentFlags(): Promise<FlagListResult> {
      const flags: AppointmentFlag[] = [];
      const seen = new Set<string>();
      let cursor: string | undefined;

      for (let index = 0; index < maxFlagPages; index += 1) {
        const page = await getPage("appointment-flags", 100, cursor);
        if (page.type === "failed") return page;
        for (const item of page.items) {
          if (!isRecord(item) || !isRecord(item.data)) return invalidResponse;
          const { name, isActive, colour, id } = item.data;
          if (typeof name !== "string" || typeof isActive !== "boolean") return invalidResponse;
          flags.push({
            name,
            isActive,
            id: typeof id === "string" || typeof id === "number" ? id : null,
            colour: typeof colour === "string" ? colour : null,
          });
        }

        if (!page.hasNextPage) return { type: "loaded", flags };
        const next = page.nextCursor;
        if (typeof next !== "string" || !next.trim() || seen.has(next)) return invalidResponse;
        seen.add(next);
        cursor = next;
      }
      return { type: "failed", reason: "page_limit" };
    },
  };
}
