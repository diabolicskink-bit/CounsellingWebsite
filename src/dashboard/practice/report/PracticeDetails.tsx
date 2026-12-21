import { ArrowUpRight, CalendarDays, ChartPie, UsersRound } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { privateRoutePaths } from "../../../app/routes";
import {
  sessionTypes, type PracticeReport, type PracticeTotals, type SessionFigures, type SessionType,
} from "../../../shared/zanda/practiceReport";
import { reviewMinimumMinutes } from "../../../shared/zanda/session";
import { plural } from "../../format";
import { formatMinutes } from "../appointmentFormat";
import { attendanceRate, money, percent, totalFigures, weekdayTotals } from "./reportNumbers";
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

export function SessionMix({ report }: { report: PracticeReport }) {
  const { current: period, previous } = report;
  const total = totalFigures(period);
  const { individual, couples } = period.mix;
  return (
    <section className="practice-panel practice-mix">
      <div className="practice-line">
        <h2><ChartPie size={19} /> Session mix & income</h2>
        <Link to={privateRoutePaths.billing}>Billing status <ArrowUpRight size={15} /></Link>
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
          <tfoot><tr><th scope="row">All sessions</th><FigureCells row={total} prior={totalFigures(previous)} /></tr></tfoot>
        </table>
      </div>
      {couples.held > 0 && individual.held > 0 && total.invoiced > 0 && !total.unchecked && !total.withoutInvoice
        && couples.invoiced >= 0 && couples.invoiced <= total.invoiced && (
        <p className="practice-takeaway">
          Couples sessions accounted for <strong>{percent(couples.minutes, total.minutes)}</strong> of client time
          and <strong>{percent(couples.invoiced, total.invoiced)}</strong> of invoiced fees.
        </p>
      )}
      {(total.unchecked > 0 || total.withoutInvoice > 0 || total.credit > 0) && (
        <p className="practice-caution">
          {total.unchecked > 0 && `Invoice checks failed for ${plural(total.unchecked, "session")}. Affected totals are hidden. `}
          {total.withoutInvoice > 0 && `No active invoice for ${plural(total.withoutInvoice, "session")}. Hourly figures exclude incomplete groups. `}
          {total.credit > 0 && `Credits of ${money(total.credit)} are separate from balances owing.`}
        </p>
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

export function Continuity({ report }: { report: PracticeReport }) {
  const [params] = useSearchParams();
  const retention = new URLSearchParams(params);
  retention.set("view", "retention");
  const { current, previous, continuing } = report;
  const { clients } = current;
  const total = clientsSeen(current);
  const linked = totalFigures(current).held - clients.unlinked;
  const repeat = clients.twice + clients.more;
  const earlier = clientsSeen(previous);
  const incomplete = clients.unlinked + previous.clients.unlinked > 0;
  return (
    <section className="practice-panel practice-continuity">
      <div className="practice-line">
        <h2><UsersRound size={19} /> Client continuity</h2>
        <Link to={{ search: retention.toString() }}>
          Retention <ArrowUpRight size={15} />
        </Link>
      </div>
      <div className="practice-highlight">
        <strong>{total}</strong>
        <span>
          {total === 1 ? "unique client record seen" : "unique client records seen"}
          {!incomplete && <Change value={total} prior={earlier} />}
        </span>
      </div>
      <dl className="practice-continuity-stats">
        <div>
          <dt>Sessions per record</dt>
          <dd>{total ? (linked / total).toFixed(1) : "—"}<small>{plural(linked, "linked session")}</small></dd>
        </div>
        <div>
          <dt>Records with 2+ sessions</dt>
          <dd>{repeat}<small>{total ? `${percent(repeat, total)} of records` : "No linked records"}</small></dd>
        </div>
      </dl>
      <p className="practice-takeaway">
        <strong>{plural(clients.initial, "initial client")}</strong> this period, compared with {previous.clients.initial} last period.{" "}
        {earlier ? <><strong>{continuing} of {earlier}</strong> {earlier === 1 ? "record" : "records"} from the previous period also had a session in this one.</>
          : "No client records were linked to sessions in the previous period."}
      </p>
      <p className="practice-note">
        A couple sharing one Zanda profile counts once.
        {incomplete && " Some sessions had no unique client link and are omitted from these counts."}
      </p>
    </section>
  );
}

export function Attendance({ report }: { report: PracticeReport }) {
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
    </section>
  );
}
