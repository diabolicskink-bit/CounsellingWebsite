import type { PracticePeriod } from "../../../shared/practicePeriod.ts";
import type {
  PracticeResponse, PracticeTotals, SessionFigures, SessionType,
} from "../../../shared/zanda/practiceReport.ts";
import { isInitialAppointment, reviewMinimumMinutes, sessionTimes } from "../../../shared/zanda/session.ts";
import type { Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Invoice } from "../endpoints/invoices.ts";
import type { Result } from "../errors.ts";
import { readReportInvoices } from "./reportInvoices.ts";

type InvoiceTotals = NonNullable<Invoice["totals"]>;
const maxProfileReads = 48;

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

/** A conflicting description stays unclassified. Only a missing signal permits a profile fallback. */
function sessionType(labels: string[]): SessionType | null {
  const individual = labels.some(label => /\bindividuals?\b/i.test(label));
  const couples = labels.some(label => /\bcouples?\b/i.test(label));
  if (individual && couples) return "other";
  return individual ? "individual" : couples ? "couples" : null;
}

/** A duplicate link on one booking counts once. A shared invoice needs a matching backlink. */
function sessionInvoices(bookings: Appointment[], invoices: Map<number, Invoice>) {
  const shared = new Set<number>();
  const seen = new Set<number>();
  for (const booking of bookings) {
    for (const id of new Set(booking.invoiceIds)) {
      if (id === null) continue;
      if (seen.has(id)) shared.add(id);
      seen.add(id);
    }
  }
  return bookings.map(booking => {
    const linked: InvoiceTotals[] = [];
    const labels: string[] = [];
    let unchecked = booking.invoiceIds === null;
    for (const id of new Set(booking.invoiceIds)) {
      const invoice = id === null ? undefined : invoices.get(id);
      if (invoice && !invoice.active) continue;
      if (!invoice?.totals || id === null || ((invoice.hasAppointment || shared.has(id))
        && (!booking.id || invoice.appointmentId !== booking.id))) {
        unchecked = true;
        continue;
      }
      linked.push(invoice.totals);
      labels.push(...invoice.items);
    }
    const type = sessionType(labels);
    const client = booking.clientIds.length === 1 ? booking.clientIds[0] : null;
    return { booking, linked, unchecked, type, client };
  });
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
  const range = { since: previousStart, until: end };
  const [appointments, payments] = await Promise.all([
    zanda.appointments.list(range),
    zanda.payments(range),
  ]);
  if (appointments.type === "failed") return appointments;

  const current = emptyPeriod(days, payments.type === "loaded");
  const previous = emptyPeriod(days, payments.type === "loaded");
  const currentClients = new Map<number, ClientAttendance>();
  const previousClients = new Map<number, ClientAttendance>();
  const daily = [...previous.days, ...current.days];
  const dayFor = (date: string) => daily[(Date.parse(date) - Date.parse(previousStart)) / 86_400_000];
  if (payments.type === "loaded") {
    for (const { date, amount } of payments.records) {
      const day = dayFor(date);
      day.received = (day.received ?? 0) + amount;
    }
  }

  const completed: Appointment[] = [];
  const seen = new Set<number>();
  const now = Date.now();
  for (const booking of appointments.records) {
    const { date, attendanceState } = booking.fields;
    if (booking.personal || attendanceState === "Rescheduled" || (booking.id && seen.has(booking.id))) continue;
    if (booking.id) seen.add(booking.id);
    const { minutes, finish } = sessionTimes(booking.fields);
    if (finish > now) continue;
    const totals = date >= start ? current : previous;
    if (minutes < reviewMinimumMinutes) {
      if (attendanceState === "Completed") totals.short++;
      continue;
    }
    switch (attendanceState) {
      case "Completed":
        completed.push(booking);
        break;
      case "Late Cancellation":
      case "No Show":
        if (attendanceState === "No Show") totals.noShows++;
        else totals.late++;
        totals.missedMinutes += minutes;
        dayFor(date).missed++;
        break;
      case "Cancelled": totals.cancelled++; break;
      default: totals.unresolved++;
    }
  }

  const invoices = await readReportInvoices(zanda, range, completed);
  const sessions = sessionInvoices(completed, invoices);
  // Prefer the selected period. Leave room in Zanda's rolling allowance for the other reads.
  const fallback = new Set<number>();
  for (const { type, client } of [...sessions].reverse()) {
    if (!type && client) fallback.add(client);
  }
  const profiles = await zanda.profiles.getMany([...fallback].slice(0, maxProfileReads));
  for (const { booking, client, linked, unchecked, type } of sessions) {
    const { date } = booking.fields;
    const totals = date >= start ? current : previous;
    const clients = date >= start ? currentClients : previousClients;
    if (client) {
      const attendance = clients.get(client) ?? { count: 0, initial: false };
      attendance.count++;
      attendance.initial ||= isInitialAppointment(booking.fields.flag);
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
  summariseClients(current, currentClients);
  summariseClients(previous, previousClients);
  const continuing = [...currentClients.keys()].filter(id => previousClients.has(id)).length;
  return { type: "loaded", report: { start, end, current, previous, continuing } };
}
