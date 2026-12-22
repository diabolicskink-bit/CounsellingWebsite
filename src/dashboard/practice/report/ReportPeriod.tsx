import { useState } from "react";
import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { maxPracticeDays, practicePeriod } from "../../../shared/practicePeriod";
import { historyMonths, maxHistoryMonths, type HistoryPeriod } from "../../../shared/zanda/continuityHistory";
import { formatDate, plural, shiftDateKey, shiftMonthKey } from "../../format";
import { monthRange, reportSearch, type reportPeriods, type reportView } from "./reportNavigation";

type PickerProps = ReturnType<typeof reportPeriods> & { view: ReturnType<typeof reportView> };
type DateOption = HistoryPeriod & { label: string };

function dateRange({ start, end }: HistoryPeriod) {
  return start === end ? formatDate(start, true) : `${formatDate(start, true)} – ${formatDate(end, true)}`;
}

function dayOptions({ period, today }: PickerProps) {
  const { start, end, days, previousStart, previousEnd } = period;
  const yesterday = shiftDateKey(today, -1);
  const lastMonth = shiftMonthKey(today.slice(0, 7), -1);
  const earlier = { start: previousStart, end: previousEnd };
  const laterEnd = shiftDateKey(end, days);
  const options: DateOption[] = [7, 28, 84].map(n => ({
    label: n === 84 ? "12 weeks" : `${n} days`,
    start: shiftDateKey(today, -n), end: yesterday,
  }));
  options.push({ label: "Last month", ...monthRange(lastMonth, lastMonth, today)! });
  return {
    options, earlier, label: "Sessions & receipts", range: period,
    later: laterEnd < today ? { start: shiftDateKey(start, days), end: laterEnd } : null,
    detail: `Compared with ${dateRange(earlier)} · ${plural(days, "day")} each`,
  };
}

function monthOptions({ history, today, view }: PickerProps) {
  const latest = shiftDateKey(today, -1).slice(0, 7);
  const first = history.start.slice(0, 7);
  const last = history.end.slice(0, 7);
  const length = historyMonths(history).length;
  const ending = (month: string, count: number) => monthRange(shiftMonthKey(month, 1 - count), month, today)!;
  const laterEnd = shiftMonthKey(last, length);
  const options = [1, 3, 6, maxHistoryMonths].map(n => ({ label: plural(n, "month"), ...ending(latest, n) }));
  return {
    options, label: view === "retention" ? "Clients who started" : "Practice activity", range: history,
    earlier: ending(shiftMonthKey(first, -1), length),
    later: last === latest ? null : ending(laterEnd > latest ? latest : laterEnd, length),
    detail: view === "retention"
      ? "Each client’s follow-up can extend beyond these months."
      : "Each month ends on its final day or yesterday in Perth.",
  };
}

/** Summary compares equal numbers of days. History and Retention share a calendar-month selection. */
export function ReportPeriod(props: PickerProps) {
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const { view, today } = props;
  const monthly = view !== "summary";
  const { options, earlier, later, range, label, detail } = monthly ? monthOptions(props) : dayOptions(props);
  const { start, end } = range;
  const selected = options.find(item => start === item.start && end === item.end);
  const inputValue = (date: string) => monthly ? date.slice(0, 7) : date;
  const type = monthly ? "month" : "date";
  const max = inputValue(shiftDateKey(today, -1));

  function apply(next: HistoryPeriod | null) {
    if (!next) return setInvalid(true);
    setEditing(false);
    setInvalid(false);
    if (next.start === start && next.end === end) return;
    setParams(reportSearch(params, monthly ? { from: next.start, to: next.end } : { start: next.start, end: next.end }));
  }
  return <section className="practice-heading report-period">
    <div>
      <div className="practice-dates">
        <button type="button" aria-label="Previous period" onClick={() => apply(earlier)}><ChevronLeft size={17} /></button>
        <div><small>{label}</small><strong>{dateRange(range)}</strong></div>
        <button type="button" aria-label="Next period" disabled={!later} onClick={() => apply(later)}><ChevronRight size={17} /></button>
      </div>
      <small>{detail}</small>
    </div>
    <div className="practice-ranges">
      {options.map(option => <button key={option.label} type="button" aria-pressed={option === selected && !editing}
        onClick={() => apply(option)}>{option.label}</button>)}
      <button type="button" aria-expanded={editing} aria-pressed={!selected || editing}
        onClick={() => { setEditing(!editing); setInvalid(false); }}><CalendarRange size={15} /> Custom</button>
    </div>
    {editing && <form onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const from = String(data.get("from"));
      const to = String(data.get("to"));
      apply(monthly ? monthRange(from, to, today) : practicePeriod(from, to, today));
    }}>
      <label>From <input type={type} name="from" required defaultValue={inputValue(start)} max={max} /></label>
      <label>To <input type={type} name="to" required defaultValue={inputValue(end)} max={max} /></label>
      <button type="submit">Apply</button>
      <span role="status">
        {invalid && "Check the date order and range. "}
        Choose up to {monthly ? `${maxHistoryMonths} months` : `${maxPracticeDays} complete days`}.
      </span>
    </form>}
  </section>;
}
