import type { ReactNode } from "react";
import {
  ChartNoAxesCombined, Clock3, Globe2, LayoutDashboard, LockKeyhole, Receipt, RefreshCw, UsersRound,
} from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { privateRoutePaths } from "../app/routes";
import useDocumentMetadata from "../app/useDocumentMetadata";
import "./shell.css";

export type LoadStatus = "error" | "loading" | "ready";

export type DashboardShellProps = {
  children: ReactNode;
  title: string;
  status: LoadStatus;
  onRefresh?: () => void;
};

export function DashboardShell({ children, title, status, onRefresh }: DashboardShellProps) {
  useDocumentMetadata(`${title} | Vive Dashboard`, "Private dashboard for Vive Counselling.", "noindex, nofollow");

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <div className="dashboard-header__inner">
          <Link className="dashboard-header__brand" to={privateRoutePaths.overview}>
            <span aria-hidden="true">V</span>
            <strong>Vive</strong> Dashboard
          </Link>
          <nav aria-label="Dashboard" className="dashboard-header__views">
            <NavLink end to={privateRoutePaths.overview}>
              <LayoutDashboard aria-hidden="true" size={16} /> Overview
            </NavLink>
            <NavLink to={privateRoutePaths.clients}>
              <UsersRound aria-hidden="true" size={16} /> Clients
            </NavLink>
            <NavLink to={privateRoutePaths.practice}>
              <ChartNoAxesCombined aria-hidden="true" size={16} /> Reports
            </NavLink>
            <NavLink to={privateRoutePaths.billing}>
              <Receipt aria-hidden="true" size={16} /> Billing
            </NavLink>
            <NavLink to={privateRoutePaths.analytics}>
              <Globe2 aria-hidden="true" size={16} /> Website
            </NavLink>
          </nav>
          <div className="dashboard-header__system">
            <span><Clock3 aria-hidden="true" size={14} /> Perth time</span>
            <span className="dashboard-header__warning">
              <LockKeyhole aria-hidden="true" size={14} />
              {import.meta.env.DEV ? "Auth bypassed locally" : "Protected"}
            </span>
            {onRefresh && (
              <button disabled={status === "loading"} onClick={onRefresh} type="button">
                <RefreshCw aria-hidden="true" size={14} />
                {status === "loading" ? "Loading" : "Refresh data"}
              </button>
            )}
          </div>
        </div>
      </header>
      <div className="dashboard-content">{children}</div>
    </main>
  );
}
