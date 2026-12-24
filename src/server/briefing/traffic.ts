import { isEnquiryEventType, type AnalyticsTrafficSource, type AnalyticsVisit } from "../../shared/reporting/reports.ts";
import type { VisitDeviceType } from "../../shared/visits/clientEnvironment.ts";

/** Referring sites listed by name before the rest are combined, so a long tail cannot crowd out the main sources. */
const namedReferrers = 4;
const listedKeywords = 5;
const listedPages = 6;

export type Tally = { visits: number; pages: number; activeSeconds: number; enquired: number };
export type SourceRow = Tally & { name: string; source: AnalyticsTrafficSource };

function clip(value: string, length: number) {
  const single = value.replace(/\s+/g, " ").trim();
  return single.length > length ? `${single.slice(0, length - 1)}…` : single;
}

/** Familiar names for common referrers, which arrive through subdomains such as l.instagram.com. */
const knownReferrers: [RegExp, string][] = [
  [/(^|\.)google\.[a-z.]+$/, "Google search"],
  [/(^|\.)bing\.com$/, "Bing search"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)facebook\.com$/, "Facebook"],
  [/(^|\.)linkedin\.com$/, "LinkedIn"],
  [/(^|\.)(chatgpt|openai)\.com$/, "ChatGPT"],
];

export function referrerName(host: string | null) {
  if (!host) return "Referral";
  const name = host.toLowerCase().replace(/^www\./, "");
  return knownReferrers.find(([pattern]) => pattern.test(name))?.[1] ?? clip(name, 40);
}

export function sourceName(source: AnalyticsTrafficSource, referrerHost: string | null) {
  if (source === "paid") return "Google Ads";
  if (source === "repeat_paid") return "Google Ads (return)";
  if (source === "referral") return referrerName(referrerHost);
  return source === "internal" ? "Internal" : "Direct";
}

function tally(visits: AnalyticsVisit[]): Tally {
  return combine(visits.map(visit => ({
    visits: 1,
    pages: visit.pageViews.length,
    activeSeconds: visit.pageViews.reduce((sum, page) => sum + page.activeSeconds, 0),
    // A visit counts once however many enquiries it made. Excluded enquiries do not count.
    enquired: Number(visit.events.some(event => isEnquiryEventType(event.eventType) && !event.isEnquiryExcluded)),
  })));
}

function combine(tallies: Tally[]): Tally {
  return tallies.reduce((total, part) => ({
    visits: total.visits + part.visits,
    pages: total.pages + part.pages,
    activeSeconds: total.activeSeconds + part.activeSeconds,
    enquired: total.enquired + part.enquired,
  }), { visits: 0, pages: 0, activeSeconds: 0, enquired: 0 });
}

function groupBy<Key>(visits: AnalyticsVisit[], key: (visit: AnalyticsVisit) => Key) {
  const groups = new Map<Key, AnalyticsVisit[]>();
  for (const visit of visits) {
    const group = groups.get(key(visit));
    if (group) group.push(visit);
    else groups.set(key(visit), [visit]);
  }
  return groups;
}

function bySize<Row extends { visits: number; name: string }>(left: Row, right: Row) {
  return right.visits - left.visits || left.name.localeCompare(right.name);
}

function sources(visits: AnalyticsVisit[]): SourceRow[] {
  const rows = [...groupBy(visits, visit => `${visit.trafficSource} ${sourceName(visit.trafficSource, visit.referrerHost)}`)]
    .map(([, group]) => ({
      ...tally(group), source: group[0].trafficSource, name: sourceName(group[0].trafficSource, group[0].referrerHost),
    }))
    .sort(bySize);
  const folded = rows.filter(row => row.source === "referral").slice(namedReferrers);
  if (folded.length < 2) return rows;
  return [...rows.filter(row => !folded.includes(row)), { ...combine(folded), source: "referral" as const, name: "Other sites" }]
    .sort(bySize);
}

function keywords(visits: AnalyticsVisit[]) {
  const paid = visits.filter(visit => visit.trafficSource === "paid" || visit.trafficSource === "repeat_paid");
  return [...groupBy(paid, visit => visit.matchedKeyword ? clip(visit.matchedKeyword, 60) : "No keyword recorded")]
    .map(([name, group]) => ({ name, ...tally(group) }))
    .sort(bySize)
    .slice(0, listedKeywords);
}

/** Views count every page load; landings count the visits that started on the page. */
function pages(visits: AnalyticsVisit[]) {
  const rows = new Map<string, { path: string; views: number; landings: number }>();
  const row = (path: string) => rows.get(path) ?? rows.set(path, { path, views: 0, landings: 0 }).get(path)!;
  for (const visit of visits) {
    row(visit.landingPath).landings += 1;
    for (const page of visit.pageViews) row(page.path).views += 1;
  }
  return [...rows.values()]
    .sort((left, right) => right.views - left.views || right.landings - left.landings || left.path.localeCompare(right.path))
    .slice(0, listedPages);
}

function devices(visits: AnalyticsVisit[]) {
  const counts: Record<VisitDeviceType, number> = { mobile: 0, desktop: 0, tablet: 0, unknown: 0 };
  for (const visit of visits) counts[visit.deviceType] += 1;
  return counts;
}

/** Perth first, then other Australian states and countries with their own counts. */
function locations(visits: AnalyticsVisit[]) {
  const states = new Map<string, number>();
  const countries = new Map<string, number>();
  let wa = 0;
  let unknown = 0;
  for (const visit of visits) {
    const country = visit.locationCountryCode;
    if (!country) unknown += 1;
    else if (country !== "AU") countries.set(country, (countries.get(country) ?? 0) + 1);
    else if (visit.locationRegionCode === "WA") wa += 1;
    else states.set(visit.locationRegionCode ?? "AU", (states.get(visit.locationRegionCode ?? "AU") ?? 0) + 1);
  }
  const ranked = (counts: Map<string, number>) =>
    [...counts].sort(([leftName, left], [rightName, right]) => right - left || leftName.localeCompare(rightName));
  return { wa, states: ranked(states), countries: ranked(countries), unknown };
}

export function trafficBreakdown(visits: AnalyticsVisit[]) {
  const all = tally(visits);
  return {
    totals: {
      ...all,
      visitors: new Set(visits.map(visit => visit.visitorId)).size,
      returning: visits.filter(visit => visit.visitNumber > 1).length,
      paid: visits.filter(visit => visit.trafficSource === "paid").length,
    },
    sources: sources(visits),
    keywords: keywords(visits),
    pages: pages(visits),
    devices: devices(visits),
    locations: locations(visits),
  };
}

export type TrafficBreakdown = ReturnType<typeof trafficBreakdown>;
