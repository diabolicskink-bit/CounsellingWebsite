import { getPerthDateKey, perthTimestamp } from "../../../shared/dates.ts";
import { type AppointmentInvoice, invoiceStatus } from "../../../shared/zanda/billing.ts";
import type {
  AppointmentClientDetail, AppointmentClientSummary, AppointmentResponse, PersonalResponse, UpcomingResponse,
} from "../../../shared/zanda/appointments.ts";
import { overviewDaysAhead, withdrawnAttendanceStates } from "../../../shared/zanda/session.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Appointment } from "../endpoints/appointments.ts";
import type { Invoice } from "../endpoints/invoices.ts";
import type { Profile } from "../endpoints/profiles.ts";
import { zandaFailure, type Result } from "../errors.ts";
import { toZandaDateTime } from "../values.ts";

export function toClientSummary({ name, clientType, timeZone }: Profile): AppointmentClientSummary {
  return { name, clientType, timeZone };
}

function ageAtSession(birth: string | null, date: string) {
  if (!birth || birth > date) return null;
  const years = Number(date.slice(0, 4)) - Number(birth.slice(0, 4));
  return years - (date.slice(5) < birth.slice(5) ? 1 : 0);
}

/** Booking details only need the age at the session. The client file separately selects birth date. */
function toClientDetail(profile: Profile, date: string): AppointmentClientDetail {
  const { id, pronouns, alert, status, since, email, phone } = profile;
  return {
    ...toClientSummary(profile), id, pronouns, alert, status, since, email, phone,
    age: ageAtSession(profile.birthDate, date),
  };
}

/** Keep a placeholder for each missing or unreadable link, in the provider's order. */
export function resolveLinked<T, Item>(
  ids: readonly (number | null)[], records: ReadonlyMap<number, T>, project: (record: T) => Item,
) {
  return ids.map(id => {
    const record = id === null ? undefined : records.get(id);
    return record ? project(record) : null;
  });
}

function toAppointmentInvoice(invoice: Invoice, appointmentId: number): AppointmentInvoice | null {
  if (invoice.hasAppointment && invoice.appointmentId !== appointmentId) return null;
  if (!invoice.active) return { status: "Deleted" };
  const { totals, number, payer, client, issued, due, emailed, items } = invoice;
  if (!totals) return null;
  return { status: invoiceStatus(totals), ...totals, number, payer: payer ?? client, issued, due, emailed, items };
}

function overviewRange() {
  const now = Date.now();
  return {
    since: getPerthDateKey(new Date(now)),
    until: getPerthDateKey(new Date(now + overviewDaysAhead * 86_400_000)),
  };
}

function isClientBooking(booking: Appointment) {
  return !booking.personal && !withdrawnAttendanceStates.has(booking.fields.attendanceState);
}

export async function listUpcomingAppointments(zanda: ZandaResources): Promise<Result<UpcomingResponse>> {
  const result = await zanda.appointments.list(overviewRange());
  if (result.type === "failed") return result;
  const scheduled = result.records.filter(isClientBooking);
  const profiles = await zanda.profiles.getMany(scheduled.flatMap(({ clientIds }) => clientIds));
  return {
    type: "loaded",
    appointments: scheduled.map(({ id, fields, location, clientIds }) => ({
      id, ...fields, location, clients: resolveLinked(clientIds, profiles, toClientSummary),
    })),
  };
}

export async function listPersonalAppointments(zanda: ZandaResources): Promise<Result<PersonalResponse>> {
  const { since, until } = overviewRange();
  const midnight = perthTimestamp(`${since}T00:00`);
  // Zanda filters by start, so include the previous week to catch blocks still in progress.
  const result = await zanda.personalAppointments({
    since: getPerthDateKey(new Date(midnight - 7 * 86_400_000)), until,
  });
  if (result.type === "failed") return result;
  const personal: PersonalResponse["personal"] = [];
  for (const { start, finish, title } of result.records) {
    if (finish === null || finish <= start) return zandaFailure("invalid_response");
    if (finish > midnight) personal.push({ start, finish, title });
  }
  return { type: "loaded", personal };
}

/** Only start times, client display names and personal titles may enter the morning email. */
export async function listDayAppointments(zanda: ZandaResources, date: string) {
  const [bookings, personal] = await Promise.all([
    zanda.appointments.list({ since: date, until: date }),
    zanda.personalAppointments({ since: date, until: date }),
  ]);
  const clients = bookings.type === "loaded" ? bookings.records.filter(isClientBooking) : null;
  const profiles = await zanda.profiles.getMany(clients?.flatMap(booking => booking.clientIds) ?? []);

  // A failed calendar must be distinguishable from an empty one.
  return {
    clients: clients?.map(({ fields, clientIds }) => ({
      startAt: fields.startAt,
      names: resolveLinked(clientIds, profiles, profile => profile.name),
    })) ?? null,
    personal: personal.type === "loaded"
      ? personal.records.map(({ start, title }) => ({ startAt: toZandaDateTime(start).slice(11, 16), title }))
      : null,
  };
}

export type DayAppointments = Awaited<ReturnType<typeof listDayAppointments>>;

/** Client-file and note access require a live booking before following any links. */
export async function readActiveBooking(zanda: ZandaResources, id: number, live = false) {
  const result = await (live ? zanda.appointments.getFresh(id) : zanda.appointments.get(id));
  if (result.type === "failed") return result;
  if (result.record.id !== id || !result.record.active) return zandaFailure("invalid_response");
  return result;
}

export async function loadAppointment(zanda: ZandaResources, id: number): Promise<Result<AppointmentResponse>> {
  const result = await readActiveBooking(zanda, id);
  if (result.type === "failed") return result;
  const { fields, practitioner, location, recurring, reminder, clientIds, invoiceIds } = result.record;
  const uniqueInvoices = invoiceIds && [...new Set(invoiceIds)];
  const [profiles, invoices] = await Promise.all([
    zanda.profiles.getMany(clientIds),
    zanda.invoices.getMany(uniqueInvoices ?? []),
  ]);

  return {
    type: "loaded",
    appointment: {
      id, ...fields, practitioner, location, reminder, recurring,
      clients: resolveLinked(clientIds, profiles, profile => toClientDetail(profile, fields.date)),
      invoices: uniqueInvoices && resolveLinked(uniqueInvoices, invoices, invoice => toAppointmentInvoice(invoice, id)),
    },
  };
}
