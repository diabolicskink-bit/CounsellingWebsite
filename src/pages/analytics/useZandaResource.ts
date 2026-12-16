import { useEffect, useState } from "react";
import { readAppointmentsFailureReason, zandaRefreshHeader, type ZandaFailureReason } from "../../contracts/zandaContract";
import type { AnalyticsReportStatus } from "./useAnalyticsReport";

type ZandaResourceResult<Data> =
  | { status: "ready"; data: Data }
  | { status: "error"; reason: ZandaFailureReason | null };

export type ZandaResource<Data> = {
  status: AnalyticsReportStatus;
  data: Data | undefined;
  explanation: string;
  retry: () => void;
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
  timeout: "Zanda didn’t respond in time.",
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
  { headers = {}, refresh = false, signal }: { headers?: Record<string, string>; refresh?: boolean; signal: AbortSignal },
): Promise<ZandaResourceResult<Data>> {
  try {
    const requestHeaders = new Headers({ ...headers, Accept: "application/json" });
    if (refresh) requestHeaders.set(zandaRefreshHeader, "1");
    const response = await fetch(url, { cache: "no-store", headers: requestHeaders, signal });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) return { status: "error", reason: readAppointmentsFailureReason(body) };
    const data = readData(body);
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
  refreshOnLoad = false,
): ZandaResource<Data> {
  const [loaded, setLoaded] = useState<LoadedResult<Data>>();
  const current = loaded?.requestUrl === requestUrl ? loaded.result : undefined;

  useEffect(() => {
    if (current && current.status !== "refresh") return;
    // Drop the previous request's data even if the next URL is invalid.
    if (!current) setLoaded(undefined);
    if (requestUrl === null) return;

    const controller = new AbortController();
    const refresh = refreshOnLoad || current?.status === "refresh";
    void fetchZandaResource(requestUrl, readData, { refresh, signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setLoaded({ requestUrl, result, refreshed: refresh });
    });
    return () => controller.abort();
  }, [current, readData, requestUrl, refreshOnLoad]);

  const status = requestUrl === null ? "error"
    : !current || current.status === "refresh" ? "loading" : current.status;

  return {
    data: current?.status === "ready" ? current.data : undefined,
    explanation: current?.status === "error" ? explainZandaFailure(current.reason) : "",
    retry: () => {
      if (requestUrl) setLoaded({ requestUrl, result: { status: "refresh" } });
    },
    status,
    refreshed: current?.status === "ready" && loaded?.refreshed === true,
  };
}
