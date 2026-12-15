import { useState } from "react";
import {
  isAnalyticsEnquiryExclusionUpdateApiResponse,
  type AnalyticsVisitEvent,
} from "../../contracts/analyticsContract";
import type { EnquiryExclusionControls } from "./VisitDetails";

async function saveEnquiryExclusion(eventId: string, excluded: boolean) {
  const response = await fetch("/api/analytics/enquiry-exclusions", {
    body: JSON.stringify({ eventId, excluded }),
    credentials: "same-origin",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    method: "PUT",
  });
  const body: unknown = await response.json();
  if (
    !response.ok
    || !isAnalyticsEnquiryExclusionUpdateApiResponse(body)
    || body.data.eventId !== eventId
    || body.data.isExcluded !== excluded
  ) {
    throw new Error("Enquiry exclusion update failed.");
  }
}

// Keep saves and errors at page level so they survive refreshes and journey navigation.
export default function useEnquiryExclusion(refreshReport: () => void) {
  const [savingEventId, setSavingEventId] = useState<string | null>(null);
  const [exclusionError, setExclusionError] = useState<string | null>(null);

  async function onToggle(visitEvent: AnalyticsVisitEvent) {
    if (savingEventId) return;
    setSavingEventId(visitEvent.id);
    setExclusionError(null);

    try {
      await saveEnquiryExclusion(visitEvent.id, !visitEvent.isEnquiryExcluded);
      refreshReport();
    } catch {
      setExclusionError("Could not save the enquiry exclusion. Please try again.");
    } finally {
      setSavingEventId(null);
    }
  }

  const enquiryExclusion: EnquiryExclusionControls = { onToggle, savingEventId };
  return { enquiryExclusion, exclusionError };
}
