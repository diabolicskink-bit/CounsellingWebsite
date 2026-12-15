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

type PathStep = {
  visit: AnalyticsVisit;
  page?: AnalyticsPageView;
  sections: VisitSection[];
  actions: AnalyticsVisitEvent[];
};

const pathActions = new Set<string>([
  visitEventTypes.consultCtaClicked,
  visitEventTypes.enquiryStarted,
  visitEventTypes.contactOptionSelected,
  visitEventTypes.enquirySent,
  visitEventTypes.emailLinkClicked,
  visitEventTypes.phoneLinkClicked,
  visitEventTypes.instagramLinkClicked,
  visitEventTypes.linkedinLinkClicked,
]);

export function buildContactBehaviour(journey: VisitorJourney) {
  // Later browsing cannot explain an earlier enquiry. Without one, include the
  // whole recorded journey, even when the visitor never opened Contact.
  const enquiry = journey.outcomes.find(isCountedEnquiry);
  const cutoff = enquiry ? Date.parse(enquiry.visitEvent.occurredAt) : Infinity;
  const steps: PathStep[] = [];
  const seen = new Set<string>();
  const returnedTo = new Set<string>();
  let started = false;
  let sent = false;
  let excluded = false;
  let pageCount = 0;
  let visitCount = 0;
  let lastPage: PathStep | undefined;

  for (const visit of journey.visits) {
    if (Date.parse(visit.startedAt) > cutoff) continue;
    visitCount += 1;
    const pages = new Map<string, PathStep>();
    const visitPaths = new Set<string>();
    const unlinked: PathStep = { visit, sections: [], actions: [] };

    for (const page of visit.pageViews) {
      if (Date.parse(page.viewedAt) > cutoff) continue;
      const path = normalizeRoutePath(page.path);
      if (seen.has(path)) returnedTo.add(path);
      visitPaths.add(path);
      const step: PathStep = { visit, page, sections: [], actions: [] };
      pages.set(page.id, step);
      if (!lastPage?.page || Date.parse(page.viewedAt) >= Date.parse(lastPage.page.viewedAt)) lastPage = step;
    }
    for (const path of visitPaths) seen.add(path);

    // Use the explicit page reference, even when two tabs overlap. Older
    // actions without a page reference stay with their visit.
    for (const event of visit.events) {
      if (Date.parse(event.occurredAt) > cutoff) continue;
      const step = event.pageViewId ? pages.get(event.pageViewId) : undefined;
      if (event.eventType === visitEventTypes.sectionVisible) {
        const section = event.properties.section;
        if (step && isVisitSection(section) && !step.sections.includes(section)) step.sections.push(section);
      } else if (pathActions.has(event.eventType)) {
        (step ?? unlinked).actions.push(event);
        if (event.eventType === visitEventTypes.enquiryStarted) started = true;
        if (event.eventType === visitEventTypes.enquirySent) sent = true;
        if (event.isEnquiryExcluded) excluded = true;
      }
    }

    pageCount += pages.size;
    steps.push(...pages.values());
    if (unlinked.actions.length) steps.push(unlinked);
  }

  return {
    steps,
    pageCount,
    visitCount,
    returnedTo: [...returnedTo],
    startedWithoutSend: started && !sent,
    excluded,
    last: lastPage ?? steps[steps.length - 1],
    enquiry: enquiry && {
      ...enquiry,
      secondsSinceArrival: secondsBetween(journey.visits[0].startedAt, enquiry.visitEvent.occurredAt),
    },
  };
}
