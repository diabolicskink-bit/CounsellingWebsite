import { useCallback } from "react";
import { ArrowUpRight, Globe2, LoaderCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { privateRoutePaths } from "../../../app/routes";
import type { PracticeAnalyticsReport, WebsiteActivityTotals } from "../../../shared/reporting/reports";
import { appointmentsApiUrls } from "../../../shared/zanda/api";
import { readPracticeReport } from "../../../shared/zanda/practiceReport";
import useAnalyticsReport from "../../analytics/reports/useAnalyticsReport";
import { DashboardShell } from "../../DashboardShell";
import { plural, shiftDateKey } from "../../format";
import useZandaResource from "../useZandaResource";
import { Attendance, Continuity, SessionMix } from "./PracticeDetails";
import { Change, PracticeTrend } from "./PracticeTrend";
import { PeriodPicker, useReportPeriod } from "./ReportPeriod";
import "./practice.css";

function enquiries(totals: WebsiteActivityTotals) {
  return totals.forms + totals.phoneClicks + totals.emailClicks;
}

function WebsiteNumbers({ report, compare }: { report: PracticeAnalyticsReport; compare: boolean }) {
  const { current, previous } = report;
  const rows = [
    ["Visitors", current.visitors, previous.visitors],
    ["Visits", current.visits, previous.visits],
    ["Paid visits", current.paid, previous.paid],
    ["Enquiries", enquiries(current), enquiries(previous)],
  ] as const;
  return (
    <>
      <div className="practice-web-stats">
        {rows.map(([label, value, prior]) => <div key={label}>
          <span>{label}</span><strong>{value}</strong>
          {compare && <Change value={value} prior={prior} />}
        </div>)}
      </div>
      <p className="practice-takeaway">
        {plural(current.forms, "form sent", "forms sent")} · {plural(current.emailClicks, "email click")} · {plural(current.phoneClicks, "phone click")}
        {current.failures > 0 && ` · ${plural(current.failures, "failed form send")}`}
      </p>
      <p className="practice-note">
        Enquiries count form sends and contact clicks. Website visitors aren’t matched to Zanda clients. Paid visits exclude repeat visits from the same ad click.
        {!compare && " The previous period extends beyond the 12 months of retained website data."}
      </p>
    </>
  );
}

export default function PracticePage() {
  const { period, today, onChange } = useReportPeriod();
  const { start, end } = period;
  const readReport = useCallback((body: unknown) => readPracticeReport(body, start, end), [start, end]);
  const practice = useZandaResource(appointmentsApiUrls.practice(period), readReport);
  const dates = `start=${start}&end=${end}`;
  const website = useAnalyticsReport(`/api/analytics?report=practice&${dates}`, "practice");
  const loading = practice.status === "loading" || website.status === "loading";
  const cutoff = shiftDateKey(today, -364);
  const report = practice.data;
  return (
    <DashboardShell title="Practice report" status={loading ? "loading" : "ready"}
      onRefresh={() => { practice.retry(); website.retry(); }}>
      <div className="practice-report">
        <PeriodPicker title="Practice report" period={period} today={today} onChange={onChange} />
        {report ? <>
          <PracticeTrend key={dates} report={report} period={period} />
          <SessionMix report={report} />
          <div className="practice-pair">
            <Continuity report={report} />
            <Attendance report={report} />
          </div>
        </> : <section className="practice-panel practice-status">
          {practice.status === "loading"
            ? <><LoaderCircle size={20} /> Checking appointments, invoices and payments…</>
            : <><span>Couldn’t load the practice report. {practice.explanation}</span>
              <button type="button" onClick={practice.retry}>Try again</button></>}
        </section>}
        <section className="practice-panel practice-website">
          <div className="practice-line">
            <h2><Globe2 size={19} /> Website enquiries</h2>
            <Link to={`${privateRoutePaths.analyticsReferrers}?${dates}`}>Traffic sources <ArrowUpRight size={15} /></Link>
          </div>
          {start < cutoff ? <p className="practice-note">This period extends beyond the 12 months of retained website data.</p>
            : website.report?.startDate === start && website.report.endDate === end
              ? <WebsiteNumbers report={website.report} compare={period.previousStart >= cutoff} />
              : <div className="practice-status">{website.status === "loading" ? "Loading website activity…" : <>
                <span>Website activity unavailable.</span><button type="button" onClick={website.retry}>Try again</button>
              </>}</div>}
        </section>
      </div>
    </DashboardShell>
  );
}
