import { useState } from "react";
import { Banknote, CalendarCheck2, Clock3, ReceiptText } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import type { PracticeReport } from "../../../shared/zanda/practiceReport";
import type { PracticePeriod } from "../../../shared/practicePeriod";
import { reviewMinimumMinutes } from "../../../shared/zanda/session";
import { formatShortDate, shiftDateKey } from "../../format";
import { formatMinutes } from "../appointmentFormat";
import { reportSearch } from "./reportNavigation";
import { money, signed, sumDays, trendBuckets, type Measure } from "./reportNumbers";

const measures = {
  held: { label: "Sessions held", icon: CalendarCheck2, format: String },
  minutes: { label: "Client hours", icon: Clock3, format: formatMinutes },
  invoiced: { label: "Session fees invoiced", icon: ReceiptText, format: money },
  received: { label: "Payments received", icon: Banknote, format: money },
};
const measureKeys = Object.keys(measures) as Measure[];

export function Change({ value, prior, format = String }: {
  value: number | null; prior: number | null; format?: (n: number) => string;
}) {
  if (value === null || prior === null) return <small>Comparison unavailable</small>;
  const difference = value - prior;
  return <small className="practice-change">
    {difference === 0 ? "No change" : <b>{signed(difference, format)}</b>}
    {" "}from {format(prior)}
  </small>;
}

function dateLabel(start: string, offset: number) {
  return formatShortDate(shiftDateKey(start, offset));
}

function Timeline({ report, period, measure }: {
  report: PracticeReport; period: PracticePeriod; measure: Measure;
}) {
  const [active, setActive] = useState<number>();
  const buckets = trendBuckets(report.current.days, report.previous.days, measure);
  const amounts = buckets.flatMap(bucket => [bucket.current ?? 0, bucket.previous ?? 0]);
  const low = Math.min(0, ...amounts);
  const high = Math.max(0, ...amounts);
  const span = high - low || 1;
  const baseline = -100 * low / span;
  const { label, format } = measures[measure];
  const valueText = (amount: number | null) => amount === null ? "Unavailable" : format(amount);
  const showLabel = Math.ceil(buckets.length / 5);
  const selected = active === undefined ? null : buckets[active];
  if (buckets.every(bucket => bucket.current === null && bucket.previous === null)) {
    return <div className="practice-timeline">
      <h2>{label} unavailable</h2>
      <p className="practice-note">Zanda didn’t return complete figures. Refresh the report to try again.</p>
    </div>;
  }

  function interval(date: string, { start, end }: typeof buckets[number]) {
    return dateLabel(date, start) + (start === end ? "" : ` – ${dateLabel(date, end)}`);
  }

  function bar(value: number | null, previous: boolean) {
    const height = 100 * Math.abs(value ?? 0) / span;
    const bottom = value !== null && value < 0 ? baseline - height : baseline;
    return <i data-previous={previous} data-missing={value === null} style={{ height: `${height}%`, bottom: `${bottom}%` }} />;
  }

  return (
    <div className="practice-timeline">
      <div className="practice-line">
        <h2>{label} by {period.days > 31 ? "week" : "day"}</h2>
        <div className="practice-legend">
          <span>{selected ? `${interval(period.start, selected)} · ${valueText(selected.current)}` : "Selected period"}</span>
          <span>{selected ? `${interval(period.previousStart, selected)} · ${valueText(selected.previous)}` : "Previous period"}</span>
        </div>
      </div>
      <div className="practice-plot" onMouseLeave={() => setActive(undefined)}>
        <div className="practice-axis"><span>{high !== low && format(high)}</span><span>{format(low)}</span></div>
        <div className="practice-bars">
          <div className="practice-baseline" style={{ bottom: `${baseline}%` }} />
          {buckets.map((bucket, index) => (
            <button key={bucket.start} type="button" aria-pressed={active === index}
              aria-label={`${interval(period.start, bucket)} · ${valueText(bucket.current)}, previous ${valueText(bucket.previous)}`}
              onFocus={() => setActive(index)} onBlur={() => setActive(undefined)}
              onMouseEnter={() => setActive(index)} onClick={() => setActive(index)}>
              {bar(bucket.previous, true)}
              {bar(bucket.current, false)}
              {index % showLabel === 0 && <span>{dateLabel(period.start, bucket.start)}</span>}
            </button>
          ))}
        </div>
      </div>
      <p className="practice-note">
        {measure === "received" ? "All active Zanda payments by receipt date, including payments for earlier sessions."
          : measure === "invoiced" ? "Charges on completed sessions by session date. A dash marks an incomplete invoice check."
          : `Completed client sessions of ${reviewMinimumMinutes} minutes or longer. Shorter appointments are counted separately below.`}
      </p>
    </div>
  );
}

export function PracticeTrend({ report, period }: { report: PracticeReport; period: PracticePeriod }) {
  const [params, setParams] = useSearchParams();
  const measure = measureKeys.find(key => key === params.get("trend")) ?? "held";
  return (
    <section className="practice-panel practice-trend">
      <div className="practice-measures">
        {measureKeys.map(key => {
          const { label, icon: Icon, format } = measures[key];
          const current = sumDays(report.current.days, key);
          const previous = sumDays(report.previous.days, key);
          return (
            <button type="button" key={key} aria-pressed={key === measure}
              onClick={() => setParams(reportSearch(params, { trend: key }), { replace: true })}>
              <span><Icon size={17} /> {label}</span>
              <strong>{current === null ? "—" : format(current)}</strong>
              {current === null ? <small>{key === "invoiced" ? "Invoice check incomplete" : "Payments unavailable"}</small>
                : <Change value={current} prior={previous} format={format} />}
            </button>
          );
        })}
      </div>
      <Timeline key={measure} report={report} period={period} measure={measure} />
    </section>
  );
}
