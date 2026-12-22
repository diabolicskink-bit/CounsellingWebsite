import { useEffect, useState } from "react";
import { isAnalyticsApiResponseOfType } from "../../../shared/reporting/validation";
import type { AnalyticsReportOfType, AnalyticsReportType } from "../../../shared/reporting/reports";
import type { LoadStatus } from "../../DashboardShell";

type LoadedReport<Type extends AnalyticsReportType> = {
  expectedType: Type;
  report: AnalyticsReportOfType<Type> | null;
  requestUrl: string;
  version: number;
};

export default function useAnalyticsReport<Type extends AnalyticsReportType>(
  requestUrl: string, expectedType: Type, { enabled = true } = {},
) {
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<LoadedReport<Type>>();
  // A retry keeps the loaded report on screen. Never show data for another request.
  const current = loaded?.requestUrl === requestUrl && loaded.expectedType === expectedType ? loaded : undefined;

  useEffect(() => {
    if (!enabled || current?.version === version) return;
    const controller = new AbortController();

    async function loadReport() {
      try {
        const response = await fetch(requestUrl, {
          credentials: "same-origin",
          headers: { Accept: "application/json" },
          // A stalled website read must not leave the whole Today or Summary refresh disabled.
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
        });
        const body: unknown = await response.json();

        if (controller.signal.aborted) return;
        if (!response.ok || !isAnalyticsApiResponseOfType(body, expectedType)) {
          throw new Error("Analytics request failed.");
        }

        setLoaded({ expectedType, report: body.data, requestUrl, version });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(
          "Analytics request failed:",
          error instanceof Error ? error.name : "UnknownError",
        );
        setLoaded({ expectedType, report: null, requestUrl, version });
      }
    }

    void loadReport();
    return () => controller.abort();
  }, [enabled, expectedType, requestUrl, version, current?.version]);

  const report = current?.report ?? null;
  const status: LoadStatus = current?.version !== version ? "loading" : report ? "ready" : "error";
  const retry = () => setVersion((previous) => previous + 1);
  return { report, retry, status };
}
