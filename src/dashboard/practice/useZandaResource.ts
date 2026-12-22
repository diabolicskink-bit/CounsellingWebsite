import { useEffect, useState } from "react";
import { readAppointmentsFailureReason, zandaRefreshHeader, type ZandaFailureReason } from "../../shared/zanda/api";
import type { LoadStatus } from "../DashboardShell";

/** The browser deadline for one dashboard request, which can involve several separately timed Zanda calls. */
export const requestTimeoutMs = 30_000;
/** Development only. Extra request headers and a log of browser events for one request. */
export type RequestTrace = { headers: Record<string, string>; log: (event: string) => void };

type ZandaResourceResult<Data> =
  | { status: "ready"; data: Data }
  | { status: "error"; reason: ZandaFailureReason | null };

export type ZandaResource<Data> = {
  status: LoadStatus;
  data: Data | undefined;
  explanation: string;
  retry: () => void;
  /** Repeat a read while allowing the server to reuse records it already checked. */
  reload: () => void;
  /** Child reads started by this result should also refresh their cached records. */
  refreshed: boolean;
};

type LoadedResult<Data> = {
  requestUrl: string;
  refreshed?: boolean;
  result: ZandaResourceResult<Data> | { status: "refresh" };
};

const failureExplanations: Record<ZandaFailureReason, string> = {
  configuration: "The Zanda API key is missing or misconfigured on this server.",
  access: "Zanda refused the API key.",
  rate_limited: "Zanda’s rate limit was reached. Try again later.",
  timeout: "The request timed out. Please try again.",
  unavailable: "Zanda is unavailable right now.",
  rejected: "Zanda rejected the request.",
  invalid_response: "Zanda’s response wasn’t in the expected format.",
  page_limit: "Zanda returned more appointments than the dashboard reads.",
};

export function explainZandaFailure(reason: ZandaFailureReason | null) {
  return reason ? failureExplanations[reason] : "";
}

/**
 * Requests one Zanda-backed dashboard resource and never throws. `readData` returns undefined when
 * the body is not the expected shape. A null reason means the server could not be reached or
 * answered without one, as the authentication middleware does.
 */
export async function fetchZandaResource<Data>(
  url: string,
  readData: (body: unknown) => Data | undefined,
  { headers = {}, refresh = false, signal, trace }: {
    headers?: Record<string, string>; refresh?: boolean; signal: AbortSignal; trace?: RequestTrace;
  },
): Promise<ZandaResourceResult<Data>> {
  try {
    const requestHeaders = new Headers({ ...headers, ...trace?.headers, Accept: "application/json" });
    if (refresh) requestHeaders.set(zandaRefreshHeader, "1");
    const response = await fetch(url, { cache: "no-store", headers: requestHeaders, signal });
    trace?.log(`Received HTTP ${response.status}`);
    const body: unknown = await response.json().catch(() => null);
    trace?.log(body === null ? "Missing or invalid JSON" : "Parsed JSON");
    if (!response.ok) return { status: "error", reason: readAppointmentsFailureReason(body) };
    const data = readData(body);
    trace?.log(data === undefined ? "Report validation failed" : "Report validated");
    return data === undefined ? { status: "error", reason: "invalid_response" } : { status: "ready", data };
  } catch {
    return { status: "error", reason: null };
  }
}

/**
 * Loads a dashboard resource for the current URL. A null URL means the request is already known to
 * be invalid. `readData` must be stable. Retrying asks the server for fresh Zanda records.
 */
export default function useZandaResource<Data>(
  requestUrl: string | null,
  readData: (body: unknown) => Data | undefined,
  { refreshOnLoad = false, enabled = true, beginTrace }: {
    /** Bypass the server cache on the first load too, as after refreshing the parent view. */
    refreshOnLoad?: boolean;
    /** A disabled resource keeps its last result and starts no request. */
    enabled?: boolean;
    beginTrace?: (refresh: boolean) => RequestTrace;
  } = {},
): ZandaResource<Data> {
  const [loaded, setLoaded] = useState<LoadedResult<Data>>();
  const current = loaded?.requestUrl === requestUrl ? loaded.result : undefined;

  useEffect(() => {
    // A hidden report can reuse its result on return without reading another set of pages.
    if (!enabled) return;
    if (current && current.status !== "refresh") return;
    // Drop the previous request's data even if the next URL is invalid.
    if (!current) setLoaded(undefined);
    if (requestUrl === null) return;

    const controller = new AbortController();
    const refresh = refreshOnLoad || current?.status === "refresh";
    let pending = true;
    let trace: RequestTrace | undefined;
    const timer = window.setTimeout(() => {
      pending = false;
      trace?.log("Browser deadline reached, aborting");
      controller.abort();
      setLoaded({ requestUrl, result: { status: "error", reason: "timeout" } });
    }, requestTimeoutMs);

    // Strict Mode immediately cleans up its first effect. Let that happen before starting a fetch.
    queueMicrotask(async () => {
      if (!pending) return;
      trace = beginTrace?.(refresh);
      const result = await fetchZandaResource(requestUrl, readData, { refresh, signal: controller.signal, trace });
      if (!pending) return;
      trace?.log(result.status === "ready" ? "Report ready" : `Request failed · ${result.reason ?? "transport or response"}`);
      pending = false;
      window.clearTimeout(timer);
      setLoaded({ requestUrl, result, refreshed: refresh });
    });
    return () => {
      if (!pending) return;
      pending = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [current, readData, requestUrl, refreshOnLoad, beginTrace, enabled]);

  const status = requestUrl === null ? "error"
    : !current || current.status === "refresh" ? "loading" : current.status;

  return {
    data: current?.status === "ready" ? current.data : undefined,
    explanation: current?.status === "error" ? explainZandaFailure(current.reason) : "",
    reload: () => setLoaded(undefined),
    retry: () => {
      if (requestUrl) setLoaded({ requestUrl, result: { status: "refresh" } });
    },
    status,
    refreshed: current?.status === "ready" && loaded?.refreshed === true,
  };
}
