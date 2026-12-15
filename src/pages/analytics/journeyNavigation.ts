import { useLocation, useNavigate } from "react-router-dom";
import { isPrivateRoutePath, privateRoutePaths } from "../../data/routes";

export type JourneyTarget = {
  eventId?: string;
  visitId?: string;
  visitorId: string;
};

export type JourneyReturn = {
  label: string;
  path: string;
};

const defaultJourneyReturn: JourneyReturn = {
  label: "daily activity",
  path: privateRoutePaths.analytics,
};

export function journeyPath({ eventId, visitId, visitorId }: JourneyTarget) {
  const params = new URLSearchParams({ visitor: visitorId });
  if (visitId) params.set("visit", visitId);
  if (eventId) params.set("event", eventId);
  return `${privateRoutePaths.analyticsJourney}?${params.toString()}`;
}

/** Opens a journey that can return to the current report, filters included. */
export function useOpenJourney(returnLabel: string) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  return (target: JourneyTarget) => {
    const journeyReturn: JourneyReturn = { label: returnLabel, path: `${pathname}${search}` };
    navigate(journeyPath(target), { state: { journeyReturn } });
  };
}

// History state survives reloads but not new tabs or pasted links, which fall back to Daily.
export function readJourneyReturn(state: unknown): JourneyReturn {
  if (typeof state !== "object" || state === null || !("journeyReturn" in state)) {
    return defaultJourneyReturn;
  }

  const { journeyReturn } = state;
  if (typeof journeyReturn !== "object" || journeyReturn === null) return defaultJourneyReturn;

  const { label, path } = journeyReturn as Partial<JourneyReturn>;
  const isAnalyticsPath = typeof path === "string"
    && path.startsWith("/")
    && !path.startsWith("//")
    && isPrivateRoutePath(path.split("?")[0]);

  return typeof label === "string" && isAnalyticsPath ? { label, path } : defaultJourneyReturn;
}
