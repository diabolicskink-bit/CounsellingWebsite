import { lazy } from "react";
import { privateRoutePaths } from "../app/routes";

export const dashboardRoutes = [
  { path: privateRoutePaths.overview, Page: lazy(() => import("./overview/OverviewPage")) },
  { path: privateRoutePaths.practice, Page: lazy(() => import("./practice/report/PracticePage")) },
  { path: privateRoutePaths.continuity, Page: lazy(() => import("./practice/report/ContinuityPage")) },
  { path: privateRoutePaths.client, Page: lazy(() => import("./practice/client/ClientPage")) },
  { path: privateRoutePaths.billing, Page: lazy(() => import("./practice/billing/BillingPage")) },
  { path: privateRoutePaths.analytics, Page: lazy(() => import("./analytics/reports/DailyPage")) },
  { path: privateRoutePaths.analyticsEnquiries, Page: lazy(() => import("./analytics/reports/EnquiriesPage")) },
  { path: privateRoutePaths.analyticsExcluded, Page: lazy(() => import("./analytics/reports/ExcludedPage")) },
  { path: privateRoutePaths.analyticsJourney, Page: lazy(() => import("./analytics/journey/VisitorJourneyPage")) },
  { path: privateRoutePaths.analyticsKeywords, Page: lazy(() => import("./analytics/reports/KeywordsPage")) },
  { path: privateRoutePaths.analyticsPageViews, Page: lazy(() => import("./analytics/reports/PageViewsPage")) },
  { path: privateRoutePaths.analyticsReferrers, Page: lazy(() => import("./analytics/reports/ReferrersPage")) },
];
