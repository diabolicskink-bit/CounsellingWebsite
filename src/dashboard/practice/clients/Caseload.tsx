import { useState } from "react";
import { ArrowRight, CalendarDays, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { sum } from "../../../shared/statistics";
import type { CurrentContinuity } from "../../../shared/zanda/currentContinuity";
import { initialFlag, reviewMinimumMinutes } from "../../../shared/zanda/session";
import { cssPercent, formatDate, formatShortDate, plural } from "../../format";
import { schedulePath } from "../navigation";
import { percent } from "../report/reportNumbers";

type ReportProps = { report: CurrentContinuity };

function CaseloadHealth({ report }: ReportProps) {
  const { active, oneBooking, multipleBookings, unbooked, initial, initialOnly, initialBooked } = report;
  const booked = oneBooking + multipleBookings;
  const ring = `conic-gradient(var(--report-purple) ${cssPercent(oneBooking, active)},
    var(--mint) 0 ${cssPercent(booked, active)}, var(--report-line) 0)`;
  return <section className="practice-panel current-health">
    <div className="practice-line">
      <h2><UsersRound size={19} /> Booking coverage</h2>
      <small>{formatShortDate(report.since)} – {formatDate(report.today, true)}</small>
    </div>
    <div className="current-coverage">
      <div className="current-ring" style={{ background: ring }}>
        <strong>{percent(booked, active)}</strong>
        <small>Booked ahead</small>
      </div>
      <div>
        <strong>{active ? `${booked} of ${plural(active, "recent client")}` : "No recent clients"}</strong>
        <dl>
          <div><dt>One booking</dt><dd>{oneBooking}</dd></div>
          <div><dt>Two or more</dt><dd>{multipleBookings}</dd></div>
          <div><dt>No booking</dt><dd>{unbooked}</dd></div>
        </dl>
      </div>
    </div>
    <div className="current-initials">
      <strong>{plural(initial, "initial client")}</strong>
      {initial > 0 && <span>
        {initial - initialOnly} returned · {initialBooked} booked for session two · {initialOnly - initialBooked} unbooked
      </span>}
    </div>
    <p className="practice-note">
      Counts everyone seen for {reviewMinimumMinutes}+ minutes in the past six weeks, even if they’ve since
      been put on hold or closed. A shared profile counts once.
    </p>
  </section>;
}

function ForwardDiary({ report: { today, until, weeks } }: ReportProps) {
  const [selected, setSelected] = useState(0);
  const week = weeks[selected];
  const totals = weeks.map(row => row.initial + row.other);
  const sessions = sum(totals);
  const initial = sum(weeks.map(row => row.initial));
  const maximum = Math.max(1, ...totals);

  return <section className="practice-panel current-diary">
    <div className="practice-line">
      <h2><CalendarDays size={19} /> Forward diary</h2>
      <small>{formatShortDate(today)} – {formatDate(until, true)}</small>
    </div>
    <div className="practice-line diary-totals">
      <strong>{plural(sessions, "session")}</strong>
      <div className="practice-legend">
        <span>{initial} initial</span><span>{sessions - initial} other</span>
      </div>
    </div>
    <div className="diary-weeks">
      {weeks.map((row, i) => (
        <button key={row.start} type="button" aria-pressed={i === selected}
          aria-label={`${formatShortDate(row.start)} – ${formatShortDate(row.end)} · ${row.initial} initial · ${row.other} other`}
          onClick={() => setSelected(i)}>
          <span>
            <b>{totals[i]}</b>
            {row.initial > 0 && <i style={{ height: cssPercent(row.initial, maximum) }} />}
            <i style={{ height: cssPercent(row.other, maximum) }} />
          </span>
          <small>{formatShortDate(row.start)}</small>
        </button>
      ))}
    </div>
    <div className="diary-detail">
      <strong>{formatShortDate(week.start)} – {formatShortDate(week.end)}</strong>
      <span>{plural(week.clients, "client")} · {week.initial} initial · {week.other} other</span>
    </div>
    <Link className="diary-link" to={schedulePath(week.start)}>
      Open week of {formatShortDate(week.start)} in Schedule <ArrowRight size={15} />
    </Link>
    <p className="practice-note">
      Counts all bookings of {reviewMinimumMinutes}+ minutes over the next six weeks, including
      sessions underway today. Zanda’s <b>{initialFlag}</b> flag identifies first sessions.
    </p>
  </section>;
}

export function Caseload({ report }: ReportProps) {
  return <div className="practice-pair current-pair">
    <CaseloadHealth report={report} />
    <ForwardDiary report={report} />
  </div>;
}
