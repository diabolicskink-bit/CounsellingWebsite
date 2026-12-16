import { useState } from "react";
import { matchesExclusionUpdate } from "../../../shared/reporting/validation";
import type { AnalyticsVisitEvent, VisitorAnalyticsReport } from "../../../shared/reporting/reports";

const endpoints = {
  eventId: "/api/analytics/enquiry-exclusions",
  visitorId: "/api/analytics/exclusions",
};

type ExclusionField = keyof typeof endpoints;
type ExclusionUpdate = {
  field: ExclusionField;
  id: string;
  status: "saving" | "error";
};

export default function useJourneyExclusions(refresh: () => void, isRefreshing: boolean) {
  const [update, setUpdate] = useState<ExclusionUpdate | null>(null);
  const isSaving = update?.status === "saving";
  const disabled = isRefreshing || isSaving;

  async function save(field: ExclusionField, id: string, excluded: boolean) {
    if (disabled) return;
    setUpdate({ field, id, status: "saving" });

    try {
      const response = await fetch(endpoints[field], {
        body: JSON.stringify({ [field]: id, excluded }),
        credentials: "same-origin",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        method: "PUT",
      });
      if (!response.ok || !matchesExclusionUpdate(await response.json(), field, id, excluded)) {
        throw new Error("Exclusion update failed.");
      }
      // Both controls read from the same report, including after a save.
      setUpdate(null);
      refresh();
    } catch {
      setUpdate({ field, id, status: "error" });
    }
  }

  return {
    disabled,
    isSaving,
    visitorStatus: update?.field === "visitorId" ? update.status : null,
    enquiryStatus: (id: string) => update?.field === "eventId" && update.id === id ? update.status : null,
    toggleEnquiry: (event: AnalyticsVisitEvent) => save("eventId", event.id, !event.isEnquiryExcluded),
    toggleVisitor: (report: VisitorAnalyticsReport) => save("visitorId", report.visitorId, !report.isExcluded),
  };
}

export type JourneyExclusions = ReturnType<typeof useJourneyExclusions>;
