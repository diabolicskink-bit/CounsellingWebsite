import { useEffect, useMemo, useState } from "react";
import {
  isAnalyticsApiResponseOfType,
  type AnalyticsReportOfType,
  type AnalyticsReportType,
} from "../../contracts/analyticsContract";

export type AnalyticsReportStatus = "error" | "loading" | "ready";

export default function useAnalyticsReport<Type extends AnalyticsReportType>(requestUrl: string, expectedType: Type) {
  // A retry can keep showing the current report. Changing the query must hide it immediately.
  const query = useMemo(() => ({ requestUrl, expectedType }), [requestUrl, expectedType]);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{
    query: typeof query;
    version: number;
    report: AnalyticsReportOfType<Type> | null;
  }>();

  useEffect(() => {
    const controller = new AbortController();

    async function loadReport() {
      try {
        const response = await fetch(query.requestUrl, {
          credentials: "same-origin",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        const body: unknown = await response.json();

        if (controller.signal.aborted) return;
        if (!response.ok || !isAnalyticsApiResponseOfType(body, query.expectedType)) {
          throw new Error("Analytics request failed.");
        }

        setResult({ query, version, report: body.data });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(
          "Analytics request failed:",
          error instanceof Error ? error.name : "UnknownError",
        );
        setResult({ query, version, report: null });
      }
    }

    void loadReport();
    return () => controller.abort();
  }, [query, version]);

  const current = result?.query === query ? result : undefined;
  const report = current?.report ?? null;
  const status: AnalyticsReportStatus = current?.version !== version ? "loading" : report ? "ready" : "error";
  const retry = () => setVersion((previous) => previous + 1);
  return { report, retry, status };
}
