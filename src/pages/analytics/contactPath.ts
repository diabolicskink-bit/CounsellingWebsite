import { articleMetadata, getArticlePath } from "../../content/articles/manifest.ts";
import type { AnalyticsPageView, AnalyticsVisit, AnalyticsVisitEvent } from "../../contracts/analyticsContract.ts";
import { isVisitSection, visitEventTypes, type VisitSection } from "../../contracts/visitEventContract.ts";
import { feesRoutePath, normalizeRoutePath, publicRoutePaths } from "../../data/routes.ts";
import { isCountedEnquiry, secondsBetween, type VisitorJourney } from "./visitorJourney.ts";

const pageNames = new Map<string, string>([
  [publicRoutePaths.home, "Home"],
  [publicRoutePaths.workingWithJoel, "Working with Joel"],
  [publicRoutePaths.inclusion, "Inclusive practice"],
  [publicRoutePaths.enmPolyamory, "ENM & polyamory"],
  [publicRoutePaths.kinkBdsm, "Kink & BDSM"],
  [publicRoutePaths.lgbtqia, "LGBTQIA+"],
  [publicRoutePaths.contact, "Contact"],
  [feesRoutePath, "Contact via Fees"],
  [publicRoutePaths.articles, "Articles"],
  [publicRoutePaths.privacyPolicy, "Privacy"],
  [publicRoutePaths.crisisSupport, "Crisis support"],
  ...articleMetadata.map(({ slug, title }) => [getArticlePath(slug), title] as const),
]);

export function pageLabel(path: string) {
  return pageNames.get(normalizeRoutePath(path)) ?? path;
}

/** One page view, or the actions of a visit that carry no page reference. */
export type ContactPathStep = {
  actions: AnalyticsVisitEvent[];
  /** Omitted when the visit continued past the enquiry, as the time could include later reading. */
  activeSeconds?: number;
  page?: AnalyticsPageView;
  sections: VisitSection[];
  visit: AnalyticsVisit;
};

const pathActionTypes = new Set<string>([
  visitEventTypes.consultCtaClicked,
  visitEventTypes.enquiryStarted,
  visitEventTypes.contactOptionSelected,
  visitEventTypes.enquirySent,
  visitEventTypes.emailLinkClicked,
  visitEventTypes.phoneLinkClicked,
  visitEventTypes.instagramLinkClicked,
  visitEventTypes.linkedinLinkClicked,
]);

function visitSteps(visit: AnalyticsVisit, cutoff: number): ContactPathStep[] {
  const isOnPath = (timestamp: string) => Date.parse(timestamp) <= cutoff;
  const endedBeforeCutoff = Date.parse(visit.lastSeenAt) < cutoff;
  const pageSteps = new Map<string, ContactPathStep>();
  const unlinked: ContactPathStep = { actions: [], sections: [], visit };

  for (const page of visit.pageViews) {
    if (!isOnPath(page.viewedAt)) continue;
    pageSteps.set(page.id, {
      actions: [],
      activeSeconds: endedBeforeCutoff ? page.activeSeconds : undefined,
      page,
      sections: [],
      visit,
    });
  }

  // Use the explicit page reference, even when two tabs overlap. Older
  // actions without a page reference stay with their visit.
  for (const event of visit.events) {
    if (!isOnPath(event.occurredAt)) continue;
    const step = event.pageViewId ? pageSteps.get(event.pageViewId) : undefined;

    if (event.eventType === visitEventTypes.sectionVisible) {
      const { section } = event.properties;
      if (step && isVisitSection(section) && !step.sections.includes(section)) step.sections.push(section);
    } else if (pathActionTypes.has(event.eventType)) {
      (step ?? unlinked).actions.push(event);
    }
  }

  const steps = [...pageSteps.values()];
  return unlinked.actions.length ? [...steps, unlinked] : steps;
}

// Overlapping visits mean the latest page view need not belong to the final step.
function latestStep(steps: ContactPathStep[]) {
  let latest = steps[steps.length - 1];
  let latestViewedAt = -Infinity;

  for (const step of steps) {
    if (!step.page) continue;
    const viewedAt = Date.parse(step.page.viewedAt);
    if (viewedAt >= latestViewedAt) [latest, latestViewedAt] = [step, viewedAt];
  }

  return latest;
}

function pathsViewedOnSeveralVisits(steps: ContactPathStep[]) {
  const visitIdsByPath = new Map<string, Set<string>>();

  for (const { page, visit } of steps) {
    if (!page) continue;
    const path = normalizeRoutePath(page.path);
    visitIdsByPath.set(path, (visitIdsByPath.get(path) ?? new Set<string>()).add(visit.id));
  }

  return [...visitIdsByPath].filter(([, visitIds]) => visitIds.size > 1).map(([path]) => path);
}

export function buildContactPath(journey: VisitorJourney) {
  // Later browsing cannot explain an earlier enquiry. Without one, include the
  // whole recorded journey, even when the visitor never opened Contact.
  const enquiry = journey.outcomes.find(isCountedEnquiry);
  const cutoff = enquiry ? Date.parse(enquiry.visitEvent.occurredAt) : Infinity;
  const visits = journey.visits.filter(({ startedAt }) => Date.parse(startedAt) <= cutoff);
  const steps = visits.flatMap((visit) => visitSteps(visit, cutoff));
  const actionTypes = new Set(steps.flatMap(({ actions }) => actions.map(({ eventType }) => eventType)));

  return {
    enquiry: enquiry && {
      ...enquiry,
      secondsSinceArrival: secondsBetween(journey.visits[0].startedAt, enquiry.visitEvent.occurredAt),
    },
    hasExcludedEnquiry: journey.outcomes.some(({ visitEvent }) => visitEvent.isEnquiryExcluded),
    last: latestStep(steps),
    pageCount: steps.filter(({ page }) => page).length,
    returnedTo: pathsViewedOnSeveralVisits(steps),
    startedWithoutSend: actionTypes.has(visitEventTypes.enquiryStarted) && !actionTypes.has(visitEventTypes.enquirySent),
    steps,
    visitCount: visits.length,
  };
}
