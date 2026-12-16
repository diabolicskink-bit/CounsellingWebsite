import { privateRoutePaths } from "../../../app/routes.ts";

type JourneyTarget = {
  eventId?: string;
  visitId?: string;
  visitorId: string;
};

export function journeyPath({ eventId, visitId, visitorId }: JourneyTarget) {
  const params = new URLSearchParams({ visitor: visitorId });
  if (visitId) params.set("visit", visitId);
  if (eventId) params.set("event", eventId);
  return `${privateRoutePaths.analyticsJourney}?${params.toString()}`;
}

// The preceding history entry already holds the report URL and all its filters.
export function journeyLink(target: JourneyTarget, journeyReturnLabel: string) {
  return { to: journeyPath(target), state: { journeyReturnLabel } };
}
