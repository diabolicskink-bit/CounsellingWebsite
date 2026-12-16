import { useState } from "react";
import { ArrowRight, CheckCheck, Clock3, Eye, EyeOff, Globe2, MapPin, Tag } from "lucide-react";
import { Link } from "react-router-dom";
import { getPerthDateKey } from "../../contracts/analyticsContract";
import {
  appointmentsApiUrls,
  overviewDaysAhead,
  readPracticeReview,
  readUpcomingAppointments,
} from "../../contracts/appointmentContract";
import { readOutstanding } from "../../contracts/billingContract";
import useDocumentMetadata from "../../hooks/useDocumentMetadata";
import { formatDate, formatTime, shiftDateKey } from "./analyticsFormatters";
import { AnalyticsShell } from "./AnalyticsShell";
import { appointmentTiming, clientSessionTime } from "./briefingTime";
import { Agenda } from "./OverviewAgenda";
import { bookingName, briefingPath, formatDayLabel, formatMinutes, plural, relativeDay } from "./overviewFormat";
import { Billing, Caseload } from "./OverviewPractice";
import { daySummary, overviewSchedule, type SessionSlot } from "./overviewSchedule";
import { Tasks, type OverviewCheck } from "./OverviewTasks";
import { Website } from "./OverviewWebsite";
import useAnalyticsReport from "./useAnalyticsReport";
import useNow from "./useNow";
import useZandaResource, { explainZandaFailure } from "./useZandaResource";
import { unansweredFailures } from "./websiteTrend";
import "./overview.css";

const websiteReportUrl = "/api/analytics?report=overview";

type FocusProps = { slot?: SessionSlot; following?: SessionSlot; today: string; now: number; hidden: boolean };

function NextSession({ slot, following, today, now, hidden }: FocusProps) {
  if (!slot) {
    return (
      <section className="overview-focus">
        <div className="overview-eyebrow"><CheckCheck size={18} /> Schedule</div>
        <h2>No upcoming sessions</h2>
        <p>Nothing else booked through {formatDayLabel(shiftDateKey(today, overviewDaysAhead))}.</p>
      </section>
    );
  }

  const elapsed = slot.current ? Math.min(1, (now - slot.start) / (slot.finish - slot.start)) : 0;
  const clients = hidden ? [] : slot.clients.filter(client => client !== null);
  const types = [...new Set(clients.map(client => client.clientType).filter(Boolean))];
  const elsewhere = clients.filter(client => client.timeZone && client.timeZone !== "Australia/Perth");

  return (
    <section className="overview-focus" data-current={slot.current}>
      <div className="overview-eyebrow">
        <span className="overview-dot" />
        {slot.current ? "In session now" : "Up next"}
        <span className="overview-countdown">{appointmentTiming(slot, now)}</span>
      </div>
      <h2>{bookingName(slot, hidden)}</h2>
      <p>{relativeDay(slot.date, today, true)} · {slot.startAt}–{slot.endAt}{slot.overnight && " (+1 day)"} · {slot.minutes} min</p>
      {!hidden && (
        <div className="overview-focus-tags">
          {types.map(type => <span key={type}><Tag size={13} /> {type}</span>)}
          {slot.location && <span><MapPin size={13} /> {slot.location}</span>}
          {elsewhere.map(({ name, timeZone }, index) => timeZone && (
            <span key={index} title={timeZone}>
              <Globe2 size={13} /> {clients.length > 1 && `${name} · `}{timeZone.split("/").pop()?.replace(/_/g, " ")} time {clientSessionTime(slot, timeZone)}
            </span>
          ))}
        </div>
      )}
      {slot.current && <div className="overview-progress"><i style={{ width: `${elapsed * 100}%` }} /></div>}
      <div className="overview-focus-actions">
        {slot.id && <Link to={briefingPath(slot.id)}>Open briefing <ArrowRight size={16} /></Link>}
        {following && (
          <span className="overview-then">
            Then {following.date === slot.date ? "" : `${relativeDay(following.date, today)} `}{following.startAt} · {bookingName(following, hidden)}
          </span>
        )}
      </div>
    </section>
  );
}

function summarizeDay(slots: SessionSlot[], today: string, focus?: SessionSlot) {
  const { count, minutes, remaining, finish } = daySummary(slots, today);
  if (!count) return focus ? `No sessions today. Next is ${relativeDay(focus.date, today)} at ${focus.startAt}.` : "No sessions today.";
  const progress = remaining ? `${remaining} still to come, finishing at ${finish?.endAt}` : "all finished";
  return `${plural(count, "session")} today · ${formatMinutes(minutes)} booked · ${progress}`;
}

type OverviewProps = { now: number; today: string; hidden: boolean; setHidden: (hide: boolean) => void };

function PracticeOverview({ now, today, hidden, setHidden }: OverviewProps) {
  const appointments = useZandaResource(appointmentsApiUrls.upcoming, readUpcomingAppointments);
  const review = useZandaResource(appointmentsApiUrls.review, readPracticeReview);
  const billing = useZandaResource(appointmentsApiUrls.outstanding, readOutstanding);
  const website = useAnalyticsReport(websiteReportUrl, "overview");
  const { slots, focus, following } = overviewSchedule(appointments.data ?? [], now);

  const zanda = { appointments, review, billing };
  const checks: OverviewCheck[] = [
    { label: "the schedule", resource: appointments },
    { label: "recent sessions", resource: review },
    { label: "billing", resource: billing },
  ].map(({ label, resource }) => ({
    label, status: resource.status, explanation: explainZandaFailure(resource.failure), retry: resource.retry,
  }));
  checks.push({ label: "website enquiries", status: website.status, retry: website.retry });
  const loading = checks.some(check => check.status === "loading");

  function refresh() {
    Object.values(zanda).forEach(resource => resource.retry());
    website.retry();
  }

  return (
    <AnalyticsShell detailTitle="Overview" status={loading ? "loading" : "ready"} onRefresh={refresh}>
      <div className="overview">
        <header className="overview-heading">
          <div>
            <p>{formatDate(today)} <span><Clock3 size={14} /> {formatTime(new Date(now).toISOString())} Perth</span></p>
            <h1>Overview</h1>
            {appointments.data && <p className="overview-summary">{summarizeDay(slots, today, focus)}</p>}
          </div>
          <button type="button" onClick={() => setHidden(!hidden)} aria-pressed={hidden}>
            {hidden ? <><Eye size={16} /> Show names</> : <><EyeOff size={16} /> Hide names</>}
          </button>
        </header>

        <div className="overview-main">
          {appointments.data ? <NextSession slot={focus} following={following} today={today} now={now} hidden={hidden} /> : (
            <section className="overview-focus overview-message">
              {appointments.status === "loading" ? <p>Loading your schedule…</p> : <>
                <h2>Schedule unavailable</h2>
                <p>Couldn’t load appointments from Zanda. {explainZandaFailure(appointments.failure)}</p>
                <button type="button" onClick={appointments.retry}>Try again</button>
              </>}
            </section>
          )}
          {appointments.data && <Agenda slots={slots} today={today} hidden={hidden} />}
          <Website report={website.report} status={website.status} retry={website.retry} today={today} />
        </div>

        <div className="overview-side">
          <Tasks today={today} hidden={hidden} review={review.data} billing={billing.data} checks={checks}
            failedSends={website.report ? unansweredFailures(website.report.enquiries, now) : []} />
          <Billing data={billing.data} loading={billing.status === "loading"}
            explanation={explainZandaFailure(billing.failure)} retry={billing.retry} />
          <Caseload data={review.data} loading={review.status === "loading"} hidden={hidden} today={today}
            explanation={explainZandaFailure(review.failure)} retry={review.retry} />
        </div>
      </div>
    </AnalyticsShell>
  );
}

export default function OverviewPage() {
  useDocumentMetadata("Overview | Vive Analytics", "Private overview for Vive Counselling.", "noindex, nofollow");
  const now = useNow();
  const [hidden, setHidden] = useState(false);
  const today = getPerthDateKey(new Date(now));
  return <PracticeOverview key={today} now={now} today={today} hidden={hidden} setHidden={setHidden} />;
}
