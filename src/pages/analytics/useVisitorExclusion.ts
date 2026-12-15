import { useEffect, useState } from "react";
import type {
  AnalyticsExclusionUpdateApiResponse,
  VisitorAnalyticsReport,
} from "../../contracts/analyticsContract";

async function saveVisitorExclusion(visitorId: string, excluded: boolean) {
  const response = await fetch("/api/analytics/exclusions", {
    body: JSON.stringify({ excluded, visitorId }),
    credentials: "same-origin",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    method: "PUT",
  });
  const body = await response.json() as Partial<AnalyticsExclusionUpdateApiResponse>;

  if (!response.ok || body.data?.visitorId !== visitorId || body.data.isExcluded !== excluded) {
    throw new Error("Analytics exclusion update failed.");
  }
}

export default function useVisitorExclusion({ isExcluded: reportedExclusion, visitorId }: VisitorAnalyticsReport) {
  const [isExcluded, setIsExcluded] = useState(reportedExclusion);
  const [status, setStatus] = useState<"error" | "idle" | "saving">("idle");

  // A reloaded report is authoritative over the last local save.
  useEffect(() => {
    setIsExcluded(reportedExclusion);
    setStatus("idle");
  }, [reportedExclusion, visitorId]);

  async function toggle() {
    const nextIsExcluded = !isExcluded;
    setStatus("saving");

    try {
      await saveVisitorExclusion(visitorId, nextIsExcluded);
      setIsExcluded(nextIsExcluded);
      setStatus("idle");
    } catch (error) {
      console.error(
        "Analytics exclusion update failed:",
        error instanceof Error ? error.name : "UnknownError",
      );
      setStatus("error");
    }
  }

  return { isExcluded, status, toggle };
}
