import type { EnquiryOutcome } from "../visits/enquiryOutcomes";

export const padCount = (count: number) => String(count).padStart(2, "0");

export const plural = (count: number, singular: string) => count === 1 ? singular : `${singular}s`;

export function outcomeTone({ kind, visitEvent }: EnquiryOutcome) {
  if (kind === "failed") return "failed";
  if (visitEvent.isEnquiryExcluded) return "excluded";
  return kind === "form" ? "sent" : "contact";
}
