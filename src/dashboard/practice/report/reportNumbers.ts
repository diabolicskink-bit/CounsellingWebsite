import { bandLabels } from "../../../shared/statistics.ts";
import { sessionTypes, type PracticeDay, type PracticeTotals, type SessionFigures } from "../../../shared/zanda/practiceReport.ts";
import { formatCents } from "../appointmentFormat.ts";

/** Labels such as `1 session`, `2–3 sessions` and `11+ sessions` for session-count bands. */
export function sessionBandLabels(upperBounds: readonly number[]) {
  return bandLabels(upperBounds, 1).map(band => `${band} ${band === "1" ? "session" : "sessions"}`);
}

/** Whole-dollar amounts drop their cents. */
export function money(cents: number) {
  return formatCents(cents).replace(/\.00$/, "");
}

export function signed(value: number, format: (n: number) => string = String) {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return sign + format(Math.abs(value));
}

/** Hold the old average fee constant first. Round the volume effect once so the two amounts reconcile to the cent. */
export function feeChange(current: SessionFigures, prior: SessionFigures) {
  if (!current.held || !prior.held || current.withoutInvoice || prior.withoutInvoice
    || current.unchecked || prior.unchecked) return null;
  const oldAverage = prior.invoiced / prior.held;
  const volume = Math.round((current.held - prior.held) * oldAverage);
  return {
    previousAverage: Math.round(oldAverage),
    average: Math.round(current.invoiced / current.held),
    volume,
    fee: current.invoiced - prior.invoiced - volume,
  };
}

/** A rounded percentage, or a dash when there is nothing to divide by. */
export function percent(count: number, total: number) {
  return total ? `${Math.round(100 * count / total)}%` : "—";
}

export type Measure = "held" | "minutes" | "invoiced" | "received";

export function sumDays(days: PracticeDay[], measure: Measure) {
  let sum = 0;
  for (const day of days) {
    const amount = day[measure];
    if (amount === null) return null;
    sum += amount;
  }
  return sum;
}

/** Use matching calendar offsets in both periods, including the last short week. */
export function trendBuckets(current: PracticeDay[], previous: PracticeDay[], measure: Measure) {
  const size = current.length > 31 ? 7 : 1;
  return Array.from({ length: Math.ceil(current.length / size) }, (_, index) => {
    const start = index * size;
    const end = Math.min(start + size, current.length);
    return {
      start, end: end - 1,
      current: sumDays(current.slice(start, end), measure),
      previous: sumDays(previous.slice(start, end), measure),
    };
  });
}

export function totalFigures({ mix }: PracticeTotals) {
  const [first, ...rest] = sessionTypes;
  const total = { ...mix[first] };
  for (const type of rest) {
    for (const key of Object.keys(total) as (keyof SessionFigures)[]) total[key] += mix[type][key];
  }
  return total;
}

export function attendanceRate(period: PracticeTotals) {
  const held = totalFigures(period).held;
  const expected = held + period.late + period.noShows;
  return expected ? Math.round(100 * held / expected) : null;
}

export function weekdayTotals(start: string, days: PracticeDay[]) {
  const rows = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(label => ({ label, held: 0, missed: 0 }));
  const first = (new Date(start).getUTCDay() + 6) % 7;
  days.forEach(({ held, missed }, index) => {
    const row = rows[(first + index) % 7];
    row.held += held;
    row.missed += missed;
  });
  return rows;
}
