import { ArrowRight, ChartNoAxesCombined, CheckCheck, Globe2, MapPin, Tag } from "lucide-react";
import { Link } from "react-router-dom";
import { privateRoutePaths } from "../../app/routes";
import { getPerthDateKey } from "../../shared/dates";
import { overviewDaysAhead } from "../../shared/zanda/session";
import { readPracticeReview } from "../../shared/zanda/appointments";
import { readOutstanding } from "../../shared/zanda/billing";
import { appointmentsApiUrls } from "../../shared/zanda/api";
import { readCaseloadSummary } from "../../shared/zanda/currentContinuity";
import { formatDate, shiftDateKey, formatDayLabel, plural, relativeDay } from "../format";
import { bookingName, clientPath, formatMinutes } from "../practice/appointmentFormat";
import { DashboardShell } from "../DashboardShell";
import { appointmentTiming, clientSessionTime, otherTimeZone } from "../practice/sessionTime";
import { TodayAgenda, useSchedule } from "./OverviewAgenda";
import { Billing, Caseload } from "./OverviewPractice";
import { daySummary, type SessionSlot } from "./overviewSchedule";
import { FailedEnquiries, Tasks } from "./OverviewTasks";
import { Website } from "./OverviewWebsite";
import useAnalyticsReport from "../analytics/reports/useAnalyticsReport";
import useNow from "../useNow";
import useZandaResource from "../practice/useZandaResource";
import { unansweredFailures } from "./websiteTrend";
import "./overview.css";

const websiteReportUrl = "/api/analytics?report=overview";

type FocusProps = { slot?: SessionSlot; following?: SessionSlot; today: string; now: number };

function NextSession({ slot, following, today, now }: FocusProps) {
  if (!slot) {
    return (
      <section className="overview-focus">
        <div className="overview-eyebrow"><CheckCheck size={18} /> Schedule</div>
        <h2>No upcoming sessions</h2>
        <p>Nothing else booked through {formatDayLabel(shiftDateKey(today, overviewDaysAhead))}.</p>
      </section>
    );
  }

  const client = slot.clients[0];
  const zone = otherTimeZone(client);

  return (
    <section className="overview-focus" data-current={slot.current}>
      <div className="overview-eyebrow">
        <span className="overview-dot" />
        {slot.current ? "In session now" : "Up next"}
        <span className="overview-countdown">{appointmentTiming(slot, now)}</span>
      </div>
      <h2>{bookingName(slot)}</h2>
      <p>{relativeDay(slot.date, today, "long")} · {slot.startAt}–{slot.endAt}{slot.overnight && " (+1 day)"} · {slot.minutes} min</p>
      {(client?.clientType || slot.location || zone) && (
        <div className="overview-focus-tags">
          {client?.clientType && <span><Tag size={13} /> {client.clientType}</span>}
          {slot.location && <span><MapPin size={13} /> {slot.location}</span>}
          {zone && (
            <span title={zone}>
              <Globe2 size={13} /> {zone.split("/").pop()?.replace(/_/g, " ")} time {clientSessionTime(slot, zone)}
            </span>
          )}
        </div>
      )}
      {slot.current && <div className="overview-progress"><i style={{ width: `${slot.progress * 100}%` }} /></div>}
      <div className="overview-focus-actions">
        {slot.id && <Link to={clientPath(slot.id)}>{slot.current ? "Open client" : "Prepare for session"} <ArrowRight size={16} /></Link>}
        {following && (
          <span className="overview-then">
            Then {following.date === slot.date ? "" : `${relativeDay(following.date, today)} `}{following.startAt} · {bookingName(following)}
          </span>
        )}
      </div>
    </section>
  );
}

function summarizeDay(slots: SessionSlot[], today: string, focus?: SessionSlot) {
  const { count, minutes, remaining, finish } = daySummary(slots, today);
  if (!count) return focus ? `No sessions today. Next: ${relativeDay(focus.date, today)} at ${focus.startAt}.` : "No sessions today.";
  const progress = finish ? `${remaining} remaining, finishing at ${finish.endAt}${finish.overnight && finish.date === today ? " tomorrow" : ""}` : "all finished";
  return `${plural(count, "session")} today · ${formatMinutes(minutes)} booked · ${progress}`;
}

type OverviewProps = { now: number; today: string };

function PracticeOverview({ now, today }: OverviewProps) {
  const calendar = useSchedule(now);
  const { appointments, personal, slots, focus, following } = calendar;
  const review = useZandaResource(appointmentsApiUrls.review, readPracticeReview);
  const caseload = useZandaResource(appointmentsApiUrls.caseloadSummary, readCaseloadSummary);
  const billing = useZandaResource(appointmentsApiUrls.outstanding, readOutstanding);
  const website = useAnalyticsReport(websiteReportUrl, "overview");
  const todayVisits = useAnalyticsReport(`/api/analytics?date=${today}`, "daily");
  const sources = [appointments, personal, review, caseload, billing, website, todayVisits];
  const loading = sources.some(source => source.status === "loading");
  const refresh = () => sources.forEach(source => source.retry());

  return (
    <DashboardShell title="Today" status={loading ? "loading" : "ready"} onRefresh={refresh}>
      <div className="overview">
        <header className="overview-heading">
          <div>
            <p className="dashboard-kicker">{formatDate(today)} · Perth</p>
            <h1 className="dashboard-title">Today</h1>
            {appointments.data && <p className="overview-summary">{summarizeDay(slots, today, focus)}</p>}
          </div>
          <Link className="overview-head-link" to={privateRoutePaths.practice}>
            <ChartNoAxesCombined size={16} /> Practice reports <ArrowRight size={15} />
          </Link>
        </header>

        <div className="overview-main">
          {appointments.data ? <NextSession slot={focus} following={following} today={today} now={now} /> : (
            <section className="overview-focus overview-message">
              {appointments.status === "loading" ? <p>Loading your schedule…</p> : <>
                <h2>Schedule unavailable</h2>
                <p>Couldn’t load appointments from Zanda. {appointments.explanation}</p>
                <button type="button" onClick={appointments.retry}>Try again</button>
              </>}
            </section>
          )}
          <TodayAgenda calendar={calendar} today={today} now={now} />
          <Website trend={website} visits={todayVisits} today={today} />
        </div>

        <div className="overview-side">
          <FailedEnquiries today={today} failed={website.report ? unansweredFailures(website.report.enquiries, now) : []} />
          <Tasks today={today} review={review} slots={slots} onRefresh={refresh} />
          <Caseload {...caseload} />
          <Billing {...billing} />
        </div>
      </div>
    </DashboardShell>
  );
}

export default function OverviewPage() {
  const now = useNow();
  const today = getPerthDateKey(new Date(now));
  return <PracticeOverview key={today} now={now} today={today} />;
}
