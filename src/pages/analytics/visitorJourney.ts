import {
  isPaidTrafficSource,
  type AnalyticsVisit,
  type AnalyticsVisitEvent,
} from "../../contracts/analyticsContract.ts";
import { visitEventTypes } from "../../contracts/visitEventContract.ts";
import { publicRoutePaths } from "../../data/routes.ts";

export type JourneyOutcomeKind = "email" | "failed" | "form" | "phone";

export type JourneyOutcome = {
  kind: JourneyOutcomeKind;
  visit: AnalyticsVisit;
  visitEvent: AnalyticsVisitEvent;
};

export type JourneyPage = {
  activeSeconds: number;
  path: string;
  views: number;
  visits: number;
};

// Contact steps in site order; direct contact is a separate route to the same outcome.
export const journeyMilestoneKeys = [
  "consultCta",
  "contactPage",
  "optionChosen",
  "formStarted",
  "formSubmitted",
  "formSent",
  "directContact",
] as const;

export type JourneyMilestoneKey = (typeof journeyMilestoneKeys)[number];

export type JourneyMoment = {
  occurredAt: string;
  visit: AnalyticsVisit;
};

export type VisitorJourney = {
  activeSeconds: number;
  milestones: Record<JourneyMilestoneKey, JourneyMoment | null>;
  outcomes: JourneyOutcome[];
  pageViews: number;
  pages: JourneyPage[];
  /** Oldest first. */
  visits: AnalyticsVisit[];
};

export type EnquiryPath = {
  firstVisit: AnalyticsVisit;
  /** Distinct paths in the order they were first read, up to the enquiry. */
  pagesBefore: string[];
  pageViewsBefore: number;
  /** Paid and repeat paid visits started by the enquiry, newest first. */
  paidVisits: AnalyticsVisit[];
  secondsSinceFirstVisit: number;
};

const outcomeKinds: Readonly<Record<string, JourneyOutcomeKind>> = {
  [visitEventTypes.enquirySent]: "form",
  [visitEventTypes.phoneLinkClicked]: "phone",
  [visitEventTypes.emailLinkClicked]: "email",
  [visitEventTypes.enquiryFailed]: "failed",
};

const milestoneEventTypes: Readonly<Record<string, JourneyMilestoneKey>> = {
  [visitEventTypes.consultCtaClicked]: "consultCta",
  [visitEventTypes.contactOptionSelected]: "optionChosen",
  [visitEventTypes.enquiryStarted]: "formStarted",
  [visitEventTypes.enquirySubmitAttempted]: "formSubmitted",
  [visitEventTypes.enquirySent]: "formSent",
  [visitEventTypes.phoneLinkClicked]: "directContact",
  [visitEventTypes.emailLinkClicked]: "directContact",
};

const time = (timestamp: string) => Date.parse(timestamp);

const secondsBetween = (start: string, end: string) =>
  Math.max(0, Math.round((time(end) - time(start)) / 1000));

function compareVisits(left: AnalyticsVisit, right: AnalyticsVisit) {
  return time(left.startedAt) - time(right.startedAt) || left.id.localeCompare(right.id);
}

function compareOutcomes(left: JourneyOutcome, right: JourneyOutcome) {
  return time(left.visitEvent.occurredAt) - time(right.visitEvent.occurredAt)
    || left.visitEvent.id.localeCompare(right.visitEvent.id);
}

export function buildVisitorJourney(reportVisits: readonly AnalyticsVisit[]): VisitorJourney {
  const visits = [...reportVisits].sort(compareVisits);
  const milestones = Object.fromEntries(
    journeyMilestoneKeys.map((key) => [key, null]),
  ) as VisitorJourney["milestones"];
  const outcomes: JourneyOutcome[] = [];
  const pages = new Map<string, JourneyPage>();
  let activeSeconds = 0;
  let pageViews = 0;

  // Overlapping visits are possible, so keep the earliest moment rather than the first seen.
  function reach(key: JourneyMilestoneKey, moment: JourneyMoment) {
    const current = milestones[key];
    if (!current || time(moment.occurredAt) < time(current.occurredAt)) milestones[key] = moment;
  }

  for (const visit of visits) {
    const visitPaths = new Set<string>();

    for (const { activeSeconds: pageSeconds, path, viewedAt } of visit.pageViews) {
      const page = pages.get(path) ?? { activeSeconds: 0, path, views: 0, visits: 0 };
      page.activeSeconds += pageSeconds;
      page.views += 1;
      if (!visitPaths.has(path)) page.visits += 1;
      visitPaths.add(path);
      pages.set(path, page);

      activeSeconds += pageSeconds;
      pageViews += 1;
      if (path === publicRoutePaths.contact) reach("contactPage", { occurredAt: viewedAt, visit });
    }

    for (const visitEvent of visit.events) {
      const kind = outcomeKinds[visitEvent.eventType];
      if (kind) outcomes.push({ kind, visit, visitEvent });

      const milestone = milestoneEventTypes[visitEvent.eventType];
      if (milestone) reach(milestone, { occurredAt: visitEvent.occurredAt, visit });
    }
  }

  return {
    activeSeconds,
    milestones,
    outcomes: outcomes.sort(compareOutcomes),
    pageViews,
    pages: [...pages.values()].sort((left, right) =>
      right.activeSeconds - left.activeSeconds
      || right.views - left.views
      || left.path.localeCompare(right.path)),
    visits,
  };
}

export function isCountedEnquiry({ kind, visitEvent }: JourneyOutcome) {
  return kind !== "failed" && !visitEvent.isEnquiryExcluded;
}

/** Time away between one visit ending and the next beginning. */
export function returnGapSeconds(previous: AnalyticsVisit, next: AnalyticsVisit) {
  return secondsBetween(previous.lastSeenAt, next.startedAt);
}

export function journeySpanSeconds(visits: readonly AnalyticsVisit[]) {
  if (!visits.length) return 0;
  const start = Math.min(...visits.map((visit) => time(visit.startedAt)));
  const end = Math.max(...visits.map((visit) => time(visit.lastSeenAt)));
  return Math.max(0, Math.round((end - start) / 1000));
}

export function enquiryPath(journey: VisitorJourney, outcome: JourneyOutcome): EnquiryPath {
  const enquiryTime = time(outcome.visitEvent.occurredAt);
  const firstVisit = journey.visits[0] ?? outcome.visit;
  const pagesBefore = new Set<string>();
  const paidVisits: AnalyticsVisit[] = [];
  let pageViewsBefore = 0;

  for (const visit of journey.visits) {
    if (time(visit.startedAt) > enquiryTime) break;
    if (isPaidTrafficSource(visit.trafficSource)) paidVisits.unshift(visit);

    for (const { path, viewedAt } of visit.pageViews) {
      if (time(viewedAt) > enquiryTime) continue;
      pageViewsBefore += 1;
      pagesBefore.add(path);
    }
  }

  return {
    firstVisit,
    pagesBefore: [...pagesBefore],
    pageViewsBefore,
    paidVisits,
    secondsSinceFirstVisit: secondsBetween(firstVisit.startedAt, outcome.visitEvent.occurredAt),
  };
}

export type JourneyFocus = {
  outcome: JourneyOutcome | null;
  visit: AnalyticsVisit | null;
};

function preferredOutcome(outcomes: JourneyOutcome[]) {
  return outcomes.find(isCountedEnquiry)
    ?? outcomes.find(({ kind }) => kind !== "failed")
    ?? outcomes[0];
}

// A requested visit wins, then the requested event's visit, then the most recent visit.
// The selected outcome is the requested event, else the best outcome in the focused visit,
// else the best in the journey, preferring counted enquiries over excluded ones and failures.
export function selectJourneyFocus(
  journey: VisitorJourney,
  { eventId, visitId }: { eventId: string | null; visitId: string | null },
): JourneyFocus {
  const requestedOutcome = journey.outcomes.find(({ visitEvent }) => visitEvent.id === eventId);
  const eventVisit = eventId
    ? journey.visits.find((visit) => visit.events.some(({ id }) => id === eventId))
    : undefined;
  const visit = journey.visits.find(({ id }) => id === visitId)
    ?? eventVisit
    ?? journey.visits[journey.visits.length - 1]
    ?? null;

  return {
    outcome: requestedOutcome
      ?? preferredOutcome(journey.outcomes.filter((outcome) => outcome.visit.id === visit?.id))
      ?? preferredOutcome(journey.outcomes)
      ?? null,
    visit,
  };
}

export function formatElapsed(seconds: number) {
  if (seconds < 60) return "under a minute";
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;

  const hours = Math.round(seconds / 3600);
  if (seconds < 86_400) return `${hours} ${hours === 1 ? "hour" : "hours"}`;

  const days = Math.round(seconds / 86_400);
  return `${days} ${days === 1 ? "day" : "days"}`;
}
