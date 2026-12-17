import { sessionTypes, type PracticeDay, type PracticeTotals, type SessionFigures } from "../../../shared/zanda/practiceReport.ts";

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
