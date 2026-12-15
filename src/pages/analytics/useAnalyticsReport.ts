import { useEffect, useState } from "react";
import {
  isAnalyticsApiResponseOfType,
  type AnalyticsReportOfType,
  type AnalyticsReportType,
} from "../../contracts/analyticsContract";

export type AnalyticsReportStatus = "error" | "loading" | "ready";

type LoadedReport<Type extends AnalyticsReportType> = {
  expectedType: Type;
  report: AnalyticsReportOfType<Type> | null;
  requestUrl: string;
  version: number;
};

export default function useAnalyticsReport<Type extends AnalyticsReportType>(requestUrl: string, expectedType: Type) {
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<LoadedReport<Type>>();

  useEffect(() => {
    const controller = new AbortController();

    async function loadReport() {
      try {
        const response = await fetch(requestUrl, {
          credentials: "same-origin",
          headers: { Accept: "application/json" },
          signal: controller.signal,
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
  }, [expectedType, requestUrl, version]);

  // A retry keeps the loaded report on screen; a report for another request is never shown.
  const current = loaded?.requestUrl === requestUrl && loaded.expectedType === expectedType ? loaded : undefined;
  const report = current?.report ?? null;
  const status: AnalyticsReportStatus = current?.version !== version ? "loading" : report ? "ready" : "error";
  const retry = () => setVersion((previous) => previous + 1);
  return { report, retry, status };
}
