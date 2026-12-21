import { ArrowRight, CheckCheck, Clock3, Globe2, MapPin, Tag } from "lucide-react";
import { Link } from "react-router-dom";
import { getPerthDateKey } from "../../shared/dates";
import { overviewDaysAhead } from "../../shared/zanda/session";
import { readPersonalAppointments, readPracticeReview, readUpcomingAppointments } from "../../shared/zanda/appointments";
import { readOutstanding } from "../../shared/zanda/billing";
import { appointmentsApiUrls } from "../../shared/zanda/api";
import { readCaseloadSummary } from "../../shared/zanda/currentContinuity";
import { formatDate, formatTime, shiftDateKey, formatDayLabel, plural, relativeDay } from "../format";
import { bookingName, clientPath, formatMinutes } from "../practice/appointmentFormat";
import { DashboardShell } from "../DashboardShell";
import { appointmentTiming, clientSessionTime, otherTimeZone } from "../practice/sessionTime";
import { Agenda } from "./OverviewAgenda";
import { Billing, Caseload } from "./OverviewPractice";
import { daySummary, overviewSchedule, type SessionSlot } from "./overviewSchedule";
import { Tasks, type OverviewCheck } from "./OverviewTasks";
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
        {slot.id && <Link to={clientPath(slot.id)}>Open client <ArrowRight size={16} /></Link>}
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
  const progress = remaining ? `${remaining} still to come, finishing at ${finish?.endAt}` : "all finished";
  return `${plural(count, "session")} today · ${formatMinutes(minutes)} booked · ${progress}`;
}

type OverviewProps = { now: number; today: string };

function PracticeOverview({ now, today }: OverviewProps) {
  const appointments = useZandaResource(appointmentsApiUrls.upcoming, readUpcomingAppointments);
  const personal = useZandaResource(appointmentsApiUrls.personal, readPersonalAppointments);
  const review = useZandaResource(appointmentsApiUrls.review, readPracticeReview);
  const caseload = useZandaResource(appointmentsApiUrls.caseloadSummary, readCaseloadSummary);
  const billing = useZandaResource(appointmentsApiUrls.outstanding, readOutstanding);
  const website = useAnalyticsReport(websiteReportUrl, "overview");
  const { slots, focus, following } = overviewSchedule(appointments.data ?? [], now);

  const checks: OverviewCheck[] = [
    { label: "the schedule", ...appointments },
    { label: "recent sessions", ...review },
    { label: "billing", ...billing },
    { label: "website enquiries", status: website.status, retry: website.retry },
  ];
  const loading = [personal, caseload, ...checks].some(source => source.status === "loading");
  const refresh = () => {
    checks.forEach(check => check.retry());
    caseload.retry();
    personal.retry();
  };

  return (
    <DashboardShell title="Overview" status={loading ? "loading" : "ready"} onRefresh={refresh}>
      <div className="overview">
        <header className="overview-heading">
          <div>
            <p>{formatDate(today)} <span><Clock3 size={14} /> {formatTime(now)} Perth</span></p>
            <h1>Overview</h1>
            {appointments.data && <p className="overview-summary">{summarizeDay(slots, today, focus)}</p>}
          </div>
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
          {(appointments.data || personal.data) && (
            <Agenda slots={slots} today={today} now={now} personal={personal} clientStatus={appointments.status} />
          )}
          <Caseload {...caseload} />
          <Website report={website.report} status={website.status} retry={website.retry} today={today} />
        </div>

        <div className="overview-side">
          <Tasks today={today} review={review.data} billing={billing.data} checks={checks}
            failedSends={website.report ? unansweredFailures(website.report.enquiries, now) : []} />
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
