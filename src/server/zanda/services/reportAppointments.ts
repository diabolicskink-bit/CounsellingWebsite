import { shiftDateKey } from "../../../shared/dates.ts";
import type { Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Result } from "../errors.ts";
import type { DateRange } from "../models.ts";

const scanWindowDays = 120;

/** Up to 120 days each, so every read keeps its own pagination limit. */
export function scanWindows(since: string, until: string) {
  const windows: DateRange[] = [];
  for (let start = since; start <= until; start = shiftDateKey(start, scanWindowDays)) {
    const last = shiftDateKey(start, scanWindowDays - 1);
    windows.push({ since: start, until: last < until ? last : until });
  }
  return windows;
}

/** Preserve appointment order across disjoint date ranges, regardless of which read completes first. */
export async function reportAppointments(
  zanda: ZandaResources, since: string, until: string,
): Promise<Result<{ records: Appointment[] }>> {
  const lists = await Promise.all(scanWindows(since, until).map(range => zanda.appointments.list(range)));
  const records: Appointment[] = [];
  for (const list of lists) {
    if (list.type === "failed") return list;
    records.push(...list.records);
  }
  return { type: "loaded", records };
}
