import { Bot, Radio, RefreshCw } from "lucide-react";
import { NavLink, useLocation, useSearchParams } from "react-router-dom";
import { privateRoutePaths } from "../../app/routes";
import { getPerthDateKey } from "../../shared/dates";
import { websiteLink } from "./reports/websitePeriod";
import { DashboardShell, type DashboardShellProps } from "../DashboardShell";
import "./analytics.css";

type AnalyticsShellProps = DashboardShellProps & {
  includeBots?: boolean;
  /** Omit on reports that ignore the bot filter. */
  onIncludeBotsChange?: (includeBots: boolean) => void;
};

const reports = [
  ["Daily", privateRoutePaths.analytics],
  ["Pages", privateRoutePaths.analyticsPageViews],
  ["Referrers", privateRoutePaths.analyticsReferrers],
  ["Enquiries", privateRoutePaths.analyticsEnquiries],
  ["Keywords", privateRoutePaths.analyticsKeywords],
  ["Excluded", privateRoutePaths.analyticsExcluded],
] as const;

export function AnalyticsShell({ children, includeBots, onIncludeBotsChange, ...dashboard }: AnalyticsShellProps) {
  const [params] = useSearchParams();
  const { pathname, search } = useLocation();
  const today = getPerthDateKey();
  return (
    <DashboardShell {...dashboard}>
      <div className="report-toolbar">
        <nav aria-label="Analytics reports" className="signal-views report-toolbar__views">
          {reports.map(([label, path]) => <NavLink key={path} end
            to={path === pathname ? path + search : websiteLink(path, params, today)}>{label}</NavLink>)}
        </nav>
        {onIncludeBotsChange && (
          <button
            aria-pressed={includeBots}
            className="report-toolbar__bots"
            onClick={() => onIncludeBotsChange(!includeBots)}
            type="button"
          >
            <Bot aria-hidden="true" size={15} />
            {includeBots ? "Bots included" : "Include bots"}
          </button>
        )}
      </div>
      {children}
    </DashboardShell>
  );
}

export function ReportState({
  onRetry,
  status,
}: {
  onRetry: () => void;
  status: "error" | "loading";
}) {
  return (
    <section className="signal-stream__empty signal-report-state" aria-live="polite">
      {status === "loading" ? (
        <span className="signal-report-state__spinner">
          <RefreshCw aria-hidden="true" size={30} />
        </span>
      ) : <Radio aria-hidden="true" size={30} />}
      <h1>{status === "loading" ? "Loading activity" : "Activity could not be loaded"}</h1>
      <p>
        {status === "loading"
          ? "Reading the latest retained visit data."
          : "The protected analytics API did not return a report."}
      </p>
      {status === "error" ? <button onClick={onRetry} type="button">Try again</button> : null}
    </section>
  );
}
