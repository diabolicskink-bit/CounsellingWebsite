import { lazy } from "react";
import { privateRoutePaths } from "../app/routes";

export const dashboardRoutes = [
  { path: privateRoutePaths.analytics, Page: lazy(() => import("./reports/DailyPage")) },
  { path: privateRoutePaths.analyticsClient, Page: lazy(() => import("./client/ClientPage")) },
  { path: privateRoutePaths.analyticsBilling, Page: lazy(() => import("./billing/BillingPage")) },
  { path: privateRoutePaths.analyticsEnquiries, Page: lazy(() => import("./reports/EnquiriesPage")) },
  { path: privateRoutePaths.analyticsExcluded, Page: lazy(() => import("./reports/ExcludedPage")) },
  { path: privateRoutePaths.analyticsJourney, Page: lazy(() => import("./journey/VisitorJourneyPage")) },
  { path: privateRoutePaths.analyticsKeywords, Page: lazy(() => import("./reports/KeywordsPage")) },
  { path: privateRoutePaths.analyticsOverview, Page: lazy(() => import("./overview/OverviewPage")) },
  { path: privateRoutePaths.analyticsPageViews, Page: lazy(() => import("./reports/PageViewsPage")) },
  { path: privateRoutePaths.analyticsReferrers, Page: lazy(() => import("./reports/ReferrersPage")) },
];
