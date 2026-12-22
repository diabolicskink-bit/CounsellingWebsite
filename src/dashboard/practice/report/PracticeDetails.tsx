import { ArrowUpRight, CalendarDays, ChartPie, UsersRound } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  sessionTypes, type PracticeReport, type PracticeTotals, type SessionFigures, type SessionType,
} from "../../../shared/zanda/practiceReport";
import { reviewDaysBack, reviewMinimumMinutes } from "../../../shared/zanda/session";
import { formatMonth, plural } from "../../format";
import { formatMinutes } from "../appointmentFormat";
import { billingPath } from "../billing/invoiceFilters";
import { tasksPath } from "../navigation";
import { monthRange, reportSearch } from "./reportNavigation";
import { attendanceRate, feeChange, money, percent, signed, totalFigures, weekdayTotals } from "./reportNumbers";
import { Change } from "./PracticeTrend";

const sessionTypeTitles: Record<SessionType, string> = { individual: "Individual", couples: "Couples", other: "Other or unclear" };

function FigureCells({ row, prior }: { row: SessionFigures; prior: SessionFigures }) {
  const billed = (cents: number) => row.unchecked ? "—" : money(cents);
  return <>
    <td>{row.held}{row.held !== prior.held && <small>was {prior.held}</small>}</td>
    <td>{formatMinutes(row.minutes)}</td>
    <td>
      {billed(row.invoiced)}
      {!row.unchecked && !prior.unchecked && row.invoiced !== prior.invoiced && <small>was {money(prior.invoiced)}</small>}
    </td>
    <td>{billed(row.paid)}</td>
    <td>{billed(row.owing)}</td>
    <td>{row.minutes && !row.withoutInvoice ? billed(Math.round(60 * row.invoiced / row.minutes)) : "—"}</td>
  </>;
}

export function SessionMix({ report, recent }: { report: PracticeReport; recent: boolean }) {
  const { current: period, previous } = report;
  const total = totalFigures(period);
  const prior = totalFigures(previous);
  const change = feeChange(total, prior);
  const { individual, couples } = period.mix;
  return (
    <section className="practice-panel practice-mix">
      <div className="practice-line">
        <h2><ChartPie size={19} /> Session mix & fees</h2>
        <Link to={billingPath("unpaid")}>All unpaid invoices <ArrowUpRight size={15} /></Link>
      </div>
      {total.held > 0 && (
        <div className="practice-split">
          {sessionTypes.map(type => {
            const count = period.mix[type].held;
            const share = Math.round(100 * count / total.held);
            return count > 0 && <div key={type} data-kind={type} style={{ flex: count }}
              title={`${sessionTypeTitles[type]} · ${plural(count, "session")} · ${share}%`}>
              {share >= 14 && `${share}%`}
            </div>;
          })}
        </div>
      )}
      <div className="practice-scroll">
        <table>
          <thead>
            <tr><th>Session type</th><th>Held</th><th>Time</th><th>Invoiced</th><th>Paid to date</th><th>Owing</th><th>Invoiced / hour</th></tr>
          </thead>
          <tbody>
            {sessionTypes.map(type => <tr key={type}>
              <th scope="row"><i data-kind={type} />{sessionTypeTitles[type]}</th>
              <FigureCells row={period.mix[type]} prior={previous.mix[type]} />
            </tr>)}
          </tbody>
          <tfoot><tr><th scope="row">All sessions</th><FigureCells row={total} prior={prior} /></tr></tfoot>
        </table>
      </div>
      {change && (change.volume !== 0 || change.fee !== 0) && (
        <div className="report-fee-change">
          <div>
            <strong>{signed(total.invoiced - prior.invoiced, money)} in fees</strong>
            <small>Average per session {money(change.previousAverage)} → {money(change.average)}</small>
          </div>
          <div>
            <strong>{signed(change.volume, money)}</strong>
            <small>From session count at the previous average</small>
          </div>
          <div>
            <strong>{signed(change.fee, money)}</strong>
            <small>From the change in average fee</small>
          </div>
        </div>
      )}
      {couples.held > 0 && individual.held > 0 && total.invoiced > 0 && !total.unchecked && !total.withoutInvoice
        && couples.invoiced >= 0 && couples.invoiced <= total.invoiced && (
        <p className="practice-takeaway">
          Couples sessions accounted for <strong>{percent(couples.minutes, total.minutes)}</strong> of client time
          and <strong>{percent(couples.invoiced, total.invoiced)}</strong> of invoiced fees.
        </p>
      )}
      {(total.unchecked > 0 || total.withoutInvoice > 0 || total.credit > 0 || prior.withoutInvoice > 0) && (
        <div className="practice-caution">
          {total.unchecked > 0 && `Invoice checks failed for ${plural(total.unchecked, "session")}. Affected totals are hidden. `}
          {total.withoutInvoice > 0 && `No active invoice for ${plural(total.withoutInvoice, "session")}. These sessions contribute $0 to invoiced fees. `}
          {prior.withoutInvoice > 0 && `${plural(prior.withoutInvoice, "session")} without an invoice in the previous period. `}
          {total.credit > 0 && `Credits of ${money(total.credit)} are separate from balances owing.`}
          {recent && total.withoutInvoice > 0 && <Link to={tasksPath("invoice")}>
            Missing invoice tasks · past {reviewDaysBack} days <ArrowUpRight size={14} />
          </Link>}
        </div>
      )}
      <p className="practice-note">
        Sessions are grouped by invoice item. {period.fromProfile > 0
          ? `${plural(period.fromProfile, "session")} used the current Zanda client type instead.`
          : "The current client type is used when the item gives no type."} Paid to date includes later payments against these invoices.
      </p>
    </section>
  );
}

/** Distinct client profiles with a completed session in the period. */
function clientsSeen({ clients }: PracticeTotals) {
  return clients.once + clients.twice + clients.more;
}

export function Continuity({ report, today }: { report: PracticeReport; today: string }) {
  const [params] = useSearchParams();
  const first = report.start.slice(0, 7);
  const last = report.end.slice(0, 7);
  const { start: from, end: to } = monthRange(first, last, today)!;
  const months = first === last ? formatMonth(first) : `${formatMonth(first)} – ${formatMonth(last)}`;
  const { current, previous, continuing } = report;
  const { clients } = current;
  const total = clientsSeen(current);
  const linked = totalFigures(current).held - clients.unlinked;
  const repeat = clients.twice + clients.more;
  const earlier = clientsSeen(previous);
  const incomplete = clients.unlinked + previous.clients.unlinked > 0;
  return (
    <section className="practice-panel practice-continuity">
      <h2><UsersRound size={19} /> Clients seen</h2>
      <div className="practice-highlight">
        <strong>{total}</strong>
        <span>
          {total === 1 ? "client seen" : "clients seen"}
          {!incomplete && <Change value={total} prior={earlier} />}
        </span>
      </div>
      <dl className="practice-continuity-stats">
        <div>
          <dt>Sessions per client</dt>
          <dd>{total ? (linked / total).toFixed(1) : "—"}<small>{plural(linked, "linked session")}</small></dd>
        </div>
        <div>
          <dt>Seen twice or more</dt>
          <dd>{repeat}<small>{total ? `${percent(repeat, total)} of clients` : "No linked clients"}</small></dd>
        </div>
      </dl>
      <p className="practice-takeaway">
        <strong>{plural(clients.initial, "initial client")}</strong> this period, compared with {previous.clients.initial} last period.{" "}
        {earlier ? <><strong>{continuing} of {earlier}</strong> seen last period also attended in this one.</>
          : "No linked clients last period."}
      </p>
      <div className="report-links report-month-links">
        <small>By calendar month · {months}</small>
        <Link to={{ search: reportSearch(params, { view: "retention", from, to }) }}>Retention <ArrowUpRight size={15} /></Link>
        <Link to={{ search: reportSearch(params, { view: "history", from, to }) }}>History <ArrowUpRight size={15} /></Link>
      </div>
      <p className="practice-note">
        A couple sharing one Zanda profile counts once.
        {incomplete && " Some sessions had no unique client link and are omitted from these counts."}
      </p>
    </section>
  );
}

export function Attendance({ report, recent }: { report: PracticeReport; recent: boolean }) {
  const { current, previous } = report;
  const rows = weekdayTotals(report.start, current.days);
  const maximum = Math.max(1, ...rows.map(day => day.held + day.missed));
  const rate = attendanceRate(current);
  const priorRate = attendanceRate(previous);
  return (
    <section className="practice-panel practice-attendance">
      <div className="practice-line">
        <h2><CalendarDays size={19} /> Attendance</h2>
        <div className="practice-legend"><span>Held</span><span>Late or missed</span></div>
      </div>
      <div className="practice-highlight">
        <strong>{rate === null ? "—" : `${rate}%`}</strong>
        <span>attendance rate<small>{priorRate === null ? "No previous rate" : `Previously ${priorRate}%`}</small></span>
      </div>
      <div className="practice-weekdays">
        {rows.map(({ label, held, missed }) => (
          <div key={label} title={`${label} · ${held} held · ${missed} late or missed`}>
            <div className="practice-stack">
              <strong>{held}{missed > 0 && <em> +{missed}</em>}</strong>
              <i style={{ height: `${100 * missed / maximum}%` }} />
              <i style={{ height: `${100 * held / maximum}%` }} />
            </div>
            {label}
          </div>
        ))}
      </div>
      <p className="practice-takeaway">
        <strong>{formatMinutes(current.missedMinutes)}</strong> lost to {plural(current.noShows, "no-show")} and {plural(current.late, "late cancellation")}.
      </p>
      <p className="practice-note">
        The rate excludes {plural(current.cancelled, "other cancellation")} and {plural(current.unresolved, "booking")} without a recorded outcome.
        {" "}{plural(current.short, "completed appointment")} under {reviewMinimumMinutes} minutes excluded from session figures.
      </p>
      {recent && current.unresolved > 0 && <Link to={tasksPath("outcome")}>
        Missing outcome tasks · past {reviewDaysBack} days <ArrowUpRight size={14} />
      </Link>}
    </section>
  );
}
