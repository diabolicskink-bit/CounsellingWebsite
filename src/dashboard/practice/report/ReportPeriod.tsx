import { useMemo, useState } from "react";
import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { getPerthDateKey } from "../../../shared/dates";
import { maxPracticeDays, practicePeriod, type PracticePeriod } from "../../../shared/practicePeriod";
import { formatDate, shiftDateKey, shiftMonthKey } from "../../format";
import useNow from "../../useNow";

export function useReportPeriod() {
  const [params, setParams] = useSearchParams();
  const today = getPerthDateKey(new Date(useNow()));
  const start = params.get("start");
  const end = params.get("end");
  const period = useMemo(() => practicePeriod(start, end, today)
    ?? practicePeriod(shiftDateKey(today, -28), shiftDateKey(today, -1), today)!, [start, end, today]);

  return { period, today, onChange: (start: string, end: string) => setParams({ start, end }) };
}

type PeriodPickerProps = {
  title?: string;
  period: PracticePeriod;
  today: string;
  onChange: (start: string, end: string) => void;
};

export function PeriodPicker(props: PeriodPickerProps) {
  const { start, end } = props.period;
  return <PeriodControls key={`${start}-${end}`} {...props} />;
}

function PeriodControls({ title, period, today, onChange }: PeriodPickerProps) {
  const [editing, setEditing] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const { start, end, days, previousStart, previousEnd } = period;
  const yesterday = shiftDateKey(today, -1);
  const month = today.slice(0, 7);
  const options = [
    { label: "7 days", start: shiftDateKey(today, -7), end: yesterday },
    { label: "28 days", start: shiftDateKey(today, -28), end: yesterday },
    { label: "12 weeks", start: shiftDateKey(today, -84), end: yesterday },
    { label: "Last month", start: `${shiftMonthKey(month, -1)}-01`, end: shiftDateKey(`${month}-01`, -1) },
  ];
  const selected = options.find(option => start === option.start && end === option.end);
  function apply(first: string, last: string) {
    if (!practicePeriod(first, last, today)) {
      setInvalid(true);
      return;
    }
    setEditing(false);
    onChange(first, last);
  }
  return (
    <header className="practice-heading">
      {title && <h1>{title}</h1>}
      <div className="practice-ranges">
        {options.map(option => <button key={option.label} type="button" aria-pressed={option === selected && !editing}
          onClick={() => apply(option.start, option.end)}>{option.label}</button>)}
        <button type="button" aria-pressed={!selected || editing} aria-expanded={editing}
          onClick={() => { setEditing(!editing); setInvalid(false); }}><CalendarRange size={15} /> Custom</button>
      </div>
      <div className="practice-dates">
        <button type="button" aria-label="Previous period" onClick={() => apply(previousStart, previousEnd)}><ChevronLeft size={17} /></button>
        <strong>{formatDate(start, true)}{start !== end && ` – ${formatDate(end, true)}`}</strong>
        <button type="button" aria-label="Next period" disabled={shiftDateKey(end, days) >= today}
          onClick={() => apply(shiftDateKey(start, days), shiftDateKey(end, days))}><ChevronRight size={17} /></button>
        <span>Compared with {formatDate(previousStart, true)}{previousStart !== previousEnd && ` – ${formatDate(previousEnd, true)}`}</span>
      </div>
      {editing && <form onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        apply(String(data.get("start")), String(data.get("end")));
      }}>
        <label>From <input type="date" name="start" required defaultValue={start} max={yesterday} /></label>
        <label>To <input type="date" name="end" required defaultValue={end} max={yesterday} /></label>
        <button type="submit">Apply dates</button>
        <span role="status">{invalid ? "Check the date order and range. " : ""}Choose up to {maxPracticeDays} complete days.</span>
      </form>}
    </header>
  );
}
