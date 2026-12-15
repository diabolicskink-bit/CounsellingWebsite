import {
  isPaidTrafficSource,
  type AnalyticsPageView,
  type AnalyticsVisit,
} from "../../contracts/analyticsContract.ts";
import { visitEventTypes } from "../../contracts/visitEventContract.ts";
import { publicRoutePaths } from "../../data/routes.ts";
import { getEnquiryOutcome, type EnquiryOutcome } from "./enquiryOutcomes.ts";

type JourneyPage = {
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

type JourneyMoment = {
  occurredAt: string;
  visit: AnalyticsVisit;
};

type JourneyVisit = AnalyticsVisit & {
  activeSeconds: number;
  outcomes: EnquiryOutcome[];
};

export type VisitorJourney = {
  activeSeconds: number;
  milestones: Partial<Record<JourneyMilestoneKey, JourneyMoment>>;
  outcomes: EnquiryOutcome[];
  pageViews: AnalyticsPageView[];
  pages: JourneyPage[];
  visits: JourneyVisit[];
};

const milestoneEventTypes = new Map<string, JourneyMilestoneKey>([
  [visitEventTypes.consultCtaClicked, "consultCta"],
  [visitEventTypes.contactOptionSelected, "optionChosen"],
  [visitEventTypes.enquiryStarted, "formStarted"],
  [visitEventTypes.enquirySubmitAttempted, "formSubmitted"],
  [visitEventTypes.enquirySent, "formSent"],
  [visitEventTypes.phoneLinkClicked, "directContact"],
  [visitEventTypes.emailLinkClicked, "directContact"],
]);

const time = Date.parse;

const secondsBetween = (start: string, end: string) =>
  Math.max(0, Math.round((time(end) - time(start)) / 1000));

function compareVisits(left: AnalyticsVisit, right: AnalyticsVisit) {
  return time(left.startedAt) - time(right.startedAt) || left.id.localeCompare(right.id);
}

function compareOutcomes(left: EnquiryOutcome, right: EnquiryOutcome) {
  return time(left.visitEvent.occurredAt) - time(right.visitEvent.occurredAt)
    || left.visitEvent.id.localeCompare(right.visitEvent.id);
}

export function buildVisitorJourney(reportVisits: readonly AnalyticsVisit[]): VisitorJourney {
  const visits: JourneyVisit[] = [];
  const milestones: VisitorJourney["milestones"] = {};
  const pages = new Map<string, JourneyPage>();

  // Overlapping visits are possible, so keep the earliest moment rather than the first seen.
  function reach(key: JourneyMilestoneKey, moment: JourneyMoment) {
    const current = milestones[key];
    if (!current || time(moment.occurredAt) < time(current.occurredAt)) milestones[key] = moment;
  }

  for (const visit of [...reportVisits].sort(compareVisits)) {
    const visitPaths = new Set<string>();
    const outcomes: EnquiryOutcome[] = [];
    let activeSeconds = 0;

    for (const { activeSeconds: pageSeconds, path, viewedAt } of visit.pageViews) {
      const page = pages.get(path) ?? { activeSeconds: 0, path, views: 0, visits: 0 };
      page.activeSeconds += pageSeconds;
      page.views += 1;
      if (!visitPaths.has(path)) page.visits += 1;
      visitPaths.add(path);
      pages.set(path, page);

      activeSeconds += pageSeconds;
      if (path === publicRoutePaths.contact) reach("contactPage", { occurredAt: viewedAt, visit });
    }

    for (const visitEvent of visit.events) {
      const outcome = getEnquiryOutcome(visit, visitEvent);
      if (outcome) outcomes.push(outcome);

      const milestone = milestoneEventTypes.get(visitEvent.eventType);
      if (milestone) reach(milestone, { occurredAt: visitEvent.occurredAt, visit });
    }

    visits.push({ ...visit, activeSeconds, outcomes: outcomes.sort(compareOutcomes) });
  }

  // Overlapping visits can interleave both page views and outcomes.
  return {
    activeSeconds: visits.reduce((total, visit) => total + visit.activeSeconds, 0),
    milestones,
    outcomes: visits.flatMap((visit) => visit.outcomes).sort(compareOutcomes),
    pageViews: visits.flatMap((visit) => visit.pageViews).sort((left, right) =>
      time(left.viewedAt) - time(right.viewedAt) || left.id.localeCompare(right.id)),
    pages: [...pages.values()].sort((left, right) =>
      right.activeSeconds - left.activeSeconds
      || right.views - left.views
      || left.path.localeCompare(right.path)),
    visits,
  };
}

export function isCountedEnquiry({ kind, visitEvent }: EnquiryOutcome) {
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

export function enquiryPath(journey: VisitorJourney, outcome: EnquiryOutcome) {
  const enquiryTime = time(outcome.visitEvent.occurredAt);
  const [firstVisit] = journey.visits;
  const views = journey.pageViews.filter(({ viewedAt }) => time(viewedAt) <= enquiryTime);
  const paidVisits = journey.visits.filter((visit) =>
    isPaidTrafficSource(visit.trafficSource) && time(visit.startedAt) <= enquiryTime);

  return {
    firstVisit,
    pagesBefore: [...new Set(views.map(({ path }) => path))],
    pageViewsBefore: views.length,
    paidVisits: paidVisits.reverse(),
    secondsSinceFirstVisit: secondsBetween(firstVisit.startedAt, outcome.visitEvent.occurredAt),
  };
}

function preferredOutcome(outcomes: EnquiryOutcome[]): EnquiryOutcome | undefined {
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
) {
  const requestedOutcome = journey.outcomes.find(({ visitEvent }) => visitEvent.id === eventId);
  const visit = journey.visits.find(({ id }) => id === visitId)
    ?? (eventId ? journey.visits.find((visit) => visit.events.some(({ id }) => id === eventId)) : null)
    ?? journey.visits[journey.visits.length - 1]
    ?? null;

  return {
    outcome: requestedOutcome
      ?? preferredOutcome(visit?.outcomes ?? [])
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
