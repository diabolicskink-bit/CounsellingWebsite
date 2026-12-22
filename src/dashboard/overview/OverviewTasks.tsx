import { ArrowRight, CheckCheck, ChevronRight, ClipboardList, MailWarning } from "lucide-react";
import { Link } from "react-router-dom";
import { privateRoutePaths } from "../../app/routes";
import type { OverviewEnquiryEvent } from "../../shared/reporting/reports";
import type { PracticeReview } from "../../shared/zanda/appointments";
import { formatDate, formatTime, plural, relativeTimestamp } from "../format";
import { sourceLabel } from "../analytics/visits/visitFormat";
import { journeyLink } from "../analytics/journey/journeyNavigation";
import type { ZandaResource } from "../practice/useZandaResource";
import { SessionTask } from "./SessionTask";
import type { SessionSlot } from "./overviewSchedule";

export function FailedEnquiries({ failed, today }: { failed: OverviewEnquiryEvent[]; today: string }) {
  if (!failed.length) return null;
  return <section className="overview-card overview-failures">
    <div className="overview-card-head"><h2><MailWarning size={18} /> Enquiry form didn’t send</h2></div>
    <p className="overview-note">No later enquiry was recorded from the same browser. They may have phoned or emailed instead.</p>
    <ul>{failed.map(event => <li key={event.eventId}>
      <Link className="overview-task-row" {...journeyLink(event, "Today")}>
        <span><strong>{relativeTimestamp(event.occurredAt, today)}</strong>
          <small>{sourceLabel(event.trafficSource)} visit · {event.landingPath}</small></span>
        <ChevronRight size={16} />
      </Link>
    </li>)}</ul>
  </section>;
}

export function Tasks({ today, review, slots, onRefresh }: {
  today: string; review: ZandaResource<PracticeReview>; slots: SessionSlot[]; onRefresh: () => void;
}) {
  const { data, status, explanation, retry } = review;
  const needsRefresh = data && slots.some(slot => slot.past && slot.finish > data.asOf);
  return <section className="overview-card overview-tasks">
    <div className="overview-card-head">
      <h2><ClipboardList size={19} /> Session tasks</h2>
      <Link className="overview-head-link" to={privateRoutePaths.tasks}>Review all <ArrowRight size={14} /></Link>
    </div>
    {data ? <>
      {needsRefresh && <p className="overview-note">A booking ended after the {formatTime(data.asOf)} check.{" "}
        <button type="button" className="overview-link-button" onClick={onRefresh}>Refresh Today</button>
      </p>}
      {data.sessions.length ? <>
        <p className="overview-note">{plural(data.sessions.length, "session")} to close off · Most recent first</p>
        <ul>{data.sessions.slice(0, 3).map(session =>
          <SessionTask key={session.id} session={session} today={today} />)}</ul>
      </> : data.notesChecked && !data.unverified.length
        ? !needsRefresh && <div className="overview-clear"><CheckCheck size={18} /> All clear from {formatDate(data.since, true)} to {formatTime(data.asOf)} today</div>
        : <p className="overview-note">No tasks found in completed checks.</p>}
      {!data.notesChecked && <p className="overview-note">Couldn’t check clinical notes.{" "}
        <button type="button" className="overview-link-button" onClick={retry}>Retry</button></p>}
      {data.unverified.length > 0 && <Link className="overview-card-link" to={privateRoutePaths.tasks}>
        {plural(data.unverified.length, "booking")} with incomplete checks <ArrowRight size={14} /></Link>}
    </> : <p className="overview-note">{status === "loading" ? "Checking sessions and notes…" : <>
      Couldn’t load session tasks. {explanation} <button type="button" className="overview-link-button" onClick={retry}>Retry</button>
    </>}</p>}
  </section>;
}
