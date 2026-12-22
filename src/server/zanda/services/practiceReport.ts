import { daysBetween } from "../../../shared/dates.ts";
import type { PracticePeriod } from "../../../shared/practicePeriod.ts";
import type { InvoiceTotals } from "../../../shared/zanda/billing.ts";
import type { PracticeResponse, PracticeTotals, SessionFigures } from "../../../shared/zanda/practiceReport.ts";
import { isInitialAppointment, reviewMinimumMinutes, sessionTimes } from "../../../shared/zanda/session.ts";
import type { Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Result } from "../errors.ts";
import { reportAppointments, scanWindows } from "./reportAppointments.ts";
import { invoiceDeadlineMs, readReportInvoices, sessionInvoices, sessionType } from "./reportInvoices.ts";

const maxProfileReads = 48;
// A final profile request can take five seconds. Keep session figures even if type hints run out.
const profileReadBudgetMs = 20_000;

function emptyFigures(): SessionFigures {
  return { held: 0, minutes: 0, invoiced: 0, paid: 0, owing: 0, credit: 0, withoutInvoice: 0, unchecked: 0 };
}

function emptyPeriod(length: number, paymentsAvailable: boolean): PracticeTotals {
  return {
    days: Array.from({ length }, () => ({
      held: 0, minutes: 0, missed: 0, invoiced: 0, received: paymentsAvailable ? 0 : null,
    })),
    mix: { individual: emptyFigures(), couples: emptyFigures(), other: emptyFigures() },
    clients: { once: 0, twice: 0, more: 0, initial: 0, unlinked: 0 },
    short: 0, late: 0, noShows: 0, cancelled: 0, unresolved: 0, missedMinutes: 0, fromProfile: 0,
  };
}

function addInvoices(group: SessionFigures, linked: InvoiceTotals[], unchecked: boolean) {
  if (unchecked) group.unchecked++;
  else if (!linked.length) group.withoutInvoice++;
  let invoiced = 0;
  for (const { charges, paid, balance } of linked) {
    invoiced += charges;
    group.paid += paid;
    group.owing += Math.max(0, balance);
    group.credit += Math.max(0, -balance);
  }
  group.invoiced += invoiced;
  return invoiced;
}

type ClientAttendance = { count: number; initial: boolean };

function summariseClients(totals: PracticeTotals, clients: Map<number, ClientAttendance>) {
  for (const { count, initial } of clients.values()) {
    if (initial) totals.clients.initial++;
    if (count === 1) totals.clients.once++;
    else if (count === 2) totals.clients.twice++;
    else totals.clients.more++;
  }
}

/** Only aggregate figures leave the server. Sessions and payments have independent date bases. */
export async function loadPracticeReport(zanda: ZandaResources, period: PracticePeriod): Promise<Result<PracticeResponse>> {
  const { start, end, days, previousStart } = period;
  const started = Date.now();
  const range = { since: previousStart, until: end };
  const [appointments, payments] = await Promise.all([
    reportAppointments(zanda, previousStart, end),
    zanda.payments.list(range),
  ]);
  if (appointments.type === "failed") return appointments;

  const paymentsLoaded = payments.type === "loaded";
  const current = { totals: emptyPeriod(days, paymentsLoaded), clients: new Map<number, ClientAttendance>() };
  const previous = { totals: emptyPeriod(days, paymentsLoaded), clients: new Map<number, ClientAttendance>() };
  const periodFor = (date: string) => date >= start ? current : previous;
  const daily = [...previous.totals.days, ...current.totals.days];
  const dayFor = (date: string) => daily[daysBetween(previousStart, date)];
  if (payments.type === "loaded") {
    for (const { date, amount } of payments.records) {
      const day = dayFor(date);
      day.received = (day.received ?? 0) + amount;
    }
  }

  const completed: Appointment[] = [];
  const now = Date.now();
  for (const booking of appointments.records) {
    const { date, attendanceState } = booking.fields;
    if (booking.personal || attendanceState === "Rescheduled") continue;
    const { minutes, finish } = sessionTimes(booking.fields);
    if (finish > now) continue;
    const { totals } = periodFor(date);
    if (minutes < reviewMinimumMinutes) {
      if (attendanceState === "Completed") totals.short++;
      continue;
    }
    switch (attendanceState) {
      case "Completed":
        completed.push(booking);
        break;
      case "No Show":
      case "Late Cancellation":
        totals[attendanceState === "No Show" ? "noShows" : "late"]++;
        totals.missedMinutes += minutes;
        dayFor(date).missed++;
        break;
      case "Cancelled":
        totals.cancelled++;
        break;
      default:
        totals.unresolved++;
    }
  }

  const invoices = await readReportInvoices(zanda, scanWindows(previousStart, end), completed, started + invoiceDeadlineMs);
  const sessions = sessionInvoices(completed, invoices);
  // Newest first, to prefer the selected period. Leave room in Zanda's rolling allowance for the other reads.
  const untyped = new Set<number>();
  for (const { type, client } of [...sessions].reverse()) {
    if (!type && client) untyped.add(client);
  }
  const profiles = await zanda.profiles.getMany([...untyped].slice(0, maxProfileReads), started + profileReadBudgetMs);
  for (const { booking, client, linked, unchecked, type } of sessions) {
    const { date, flag } = booking.fields;
    const { totals, clients } = periodFor(date);
    if (client) {
      const attendance = clients.get(client) ?? { count: 0, initial: false };
      attendance.count++;
      attendance.initial ||= isInitialAppointment(flag);
      clients.set(client, attendance);
    } else totals.clients.unlinked++;
    const category = type ?? (client ? sessionType([profiles.get(client)?.clientType ?? ""]) : null) ?? "other";
    if (!type && category !== "other") totals.fromProfile++;
    const group = totals.mix[category];
    const day = dayFor(date);
    const { minutes } = sessionTimes(booking.fields);
    day.held++;
    day.minutes += minutes;
    group.held++;
    group.minutes += minutes;
    const invoiced = addInvoices(group, linked, unchecked);
    day.invoiced = unchecked || day.invoiced === null ? null : day.invoiced + invoiced;
  }
  summariseClients(current.totals, current.clients);
  summariseClients(previous.totals, previous.clients);
  const continuing = [...current.clients.keys()].filter(id => previous.clients.has(id)).length;
  return { type: "loaded", report: { start, end, current: current.totals, previous: previous.totals, continuing } };
}
