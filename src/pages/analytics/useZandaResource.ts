import { useEffect, useState } from "react";
import { readAppointmentsFailureReason, zandaRefreshHeader, type ZandaFailureReason } from "../../contracts/appointmentContract";
import type { AnalyticsReportStatus } from "./useAnalyticsReport";

type ZandaResourceResult<Data> =
  | { status: "ready"; data: Data }
  | { status: "error"; reason: ZandaFailureReason | null };

type LoadedResult<Data> = {
  requestUrl: string;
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
 * Loads a Zanda-backed dashboard resource. A null URL means the request is already known to be
 * invalid. `readData` must be stable and return undefined when the body is not the expected shape.
 */
export default function useZandaResource<Data>(
  requestUrl: string | null,
  readData: (body: unknown) => Data | undefined,
) {
  const [loaded, setLoaded] = useState<LoadedResult<Data>>();
  const current = loaded?.requestUrl === requestUrl ? loaded.result : undefined;

  useEffect(() => {
    if (current && current.status !== "refresh") return;
    // Drop the previous request's data even if the next URL is invalid.
    if (!current) setLoaded(undefined);
    if (requestUrl === null) return;
    const controller = new AbortController();

    async function load(url: string): Promise<ZandaResourceResult<Data>> {
      try {
        const headers = new Headers({ Accept: "application/json" });
        if (current?.status === "refresh") headers.set(zandaRefreshHeader, "1");
        const response = await fetch(url, {
          cache: "no-store",
          headers,
          signal: controller.signal,
        });
        const body: unknown = await response.json();
        if (!response.ok) return { status: "error", reason: readAppointmentsFailureReason(body) };
        const data = readData(body);
        return data === undefined
          ? { status: "error", reason: "invalid_response" }
          : { status: "ready", data };
      } catch {
        return { status: "error", reason: null };
      }
    }

    void load(requestUrl).then((result) => {
      if (!controller.signal.aborted) setLoaded({ requestUrl, result });
    });
    return () => controller.abort();
  }, [current, readData, requestUrl]);

  const status: AnalyticsReportStatus = requestUrl === null ? "error"
    : !current || current.status === "refresh" ? "loading" : current.status;

  return {
    data: current?.status === "ready" ? current.data : undefined,
    failure: current?.status === "error" ? current.reason : null,
    retry: () => {
      if (requestUrl) setLoaded({ requestUrl, result: { status: "refresh" } });
    },
    status,
  };
}
