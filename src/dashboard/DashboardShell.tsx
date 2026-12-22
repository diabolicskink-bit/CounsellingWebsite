import { useEffect, useState, type ReactNode } from "react";
import {
  CalendarDays, ChartNoAxesCombined, ClipboardList, EyeOff, Globe2, LayoutDashboard,
  LockKeyhole, Receipt, RefreshCw, Search, UsersRound,
} from "lucide-react";
import { Link, NavLink, useLocation, useSearchParams } from "react-router-dom";
import { normalizeRoutePath, privateRoutePaths as paths } from "../app/routes";
import useDocumentMetadata from "../app/useDocumentMetadata";
import { reportSearch, reportView } from "./practice/report/reportNavigation";
import { useHideDashboard } from "./DashboardWorkspace";
import { ClientFinder } from "./practice/ClientFinder";
import { formatTime } from "./format";
import useNow from "./useNow";

export type LoadStatus = "error" | "loading" | "ready";

export type DashboardShellProps = {
  children: ReactNode;
  title: string;
  status: LoadStatus;
  onRefresh?: () => void;
};

function ReportLinks() {
  const [params] = useSearchParams();
  const current = reportView(params);
  return <div className="dashboard-subnav">
    {(["summary", "retention", "history"] as const).map(view =>
      <Link key={view} aria-current={current === view ? "page" : undefined}
        to={{ pathname: paths.practice, search: reportSearch(params, { view }) }}>
        {view[0].toUpperCase() + view.slice(1)}
      </Link>)}
  </div>;
}

function Navigation() {
  const { pathname } = useLocation();
  const path = normalizeRoutePath(pathname);
  return <nav className="dashboard-nav" aria-label="Dashboard">
    <span>Day to day</span>
    <NavLink end to={paths.overview}><LayoutDashboard /> Today</NavLink>
    <NavLink to={paths.schedule}><CalendarDays /> Schedule</NavLink>
    <NavLink to={paths.tasks}><ClipboardList /> <span><span>Session </span>tasks</span></NavLink>
    <NavLink to={paths.clients} className={path === paths.client ? "active" : undefined}><UsersRound /> Clients</NavLink>
    <NavLink to={paths.billing}><Receipt /> Billing</NavLink>
    <span>Insights</span>
    <NavLink to={paths.practice}><ChartNoAxesCombined /> Reports</NavLink>
    {path === paths.practice && <ReportLinks />}
    <NavLink to={paths.analytics}><Globe2 /> Website</NavLink>
  </nav>;
}

function DashboardClock() {
  const now = useNow();
  return <span className="dashboard-clock">{formatTime(now)} Perth</span>;
}

export function DashboardShell({ children, title, status, onRefresh }: DashboardShellProps) {
  useDocumentMetadata(`${title} | Vive Dashboard`, "Private dashboard for Vive Counselling.", "noindex, nofollow");
  const hide = useHideDashboard();
  const [finding, setFinding] = useState(false);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" || event.defaultPrevented) return;
      event.preventDefault();
      if (!document.querySelector("dialog[open]")) setFinding(true);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  return (
    <div className="dashboard-shell">
      <header className="dashboard-header">
        <Link className="dashboard-brand" to={paths.overview}>
          <span aria-hidden="true">V</span><strong>Vive<small>Counselling</small></strong>
        </Link>
        <button className="dashboard-find" onClick={() => setFinding(true)} type="button" title="Find a client (Ctrl or ⌘ + K)">
          <Search size={16} /> Find client <kbd>{globalThis.navigator?.platform?.includes("Mac") ? "⌘ K" : "Ctrl K"}</kbd>
        </button>
        <Navigation />
        <div className="dashboard-tools">
          <DashboardClock />
          {onRefresh && <button disabled={status === "loading"} onClick={onRefresh} type="button" title="Refresh data">
            <RefreshCw size={16} /> {status === "loading" ? "Loading" : "Refresh"}
          </button>}
          <button onClick={hide} type="button" title="Hide dashboard (Escape)"><EyeOff size={16} /> Hide <kbd>Esc</kbd></button>
          <span className="dashboard-security" data-local={import.meta.env.DEV}>
            <LockKeyhole size={13} /> {import.meta.env.DEV ? "Auth bypassed locally" : "Protected"}
          </span>
        </div>
      </header>
      <main className="dashboard-content">{children}</main>
      {finding && <ClientFinder onClose={() => setFinding(false)} />}
    </div>
  );
}
