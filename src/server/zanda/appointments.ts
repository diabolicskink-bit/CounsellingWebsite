import { getPerthDateKey } from "../../contracts/analyticsContract.ts";
import {
  overviewDaysAhead,
  withdrawnAttendanceStates,
  type AppointmentClientDetail,
  type AppointmentClientSummary,
  type AppointmentDetail,
  type AppointmentSchedule,
  type UpcomingAppointment,
} from "../../contracts/appointmentContract.ts";
import { isRecord, isZandaId } from "../../contracts/zandaContract.ts";
import { zandaFailure, type Appointment, type AppointmentRow, type Profile, type ZandaFailure } from "./contracts.ts";
import { toAppointmentInvoice } from "./invoices.ts";
import { dateOf, linkedId, linkedIds, nameOf, readSchedule, text } from "./records.ts";
import type { ZandaTransport } from "./transport.ts";

export function toClientSummary(profile: Profile): AppointmentClientSummary {
  const givenName = text(profile.preferredName) ?? text(profile.firstName);
  return {
    name: [givenName, text(profile.lastName)].filter(Boolean).join(" ") || null,
    clientType: nameOf(profile.customCategory),
    timeZone: text(profile.timeZone),
  };
}

function ageAtSession(birth: string | null, date: string) {
  if (!birth || birth > date) return null;
  const years = Number(date.slice(0, 4)) - Number(birth.slice(0, 4));
  return years - (date.slice(5) < birth.slice(5) ? 1 : 0);
}

/** The date of birth stays on the server. Only the age at this session is returned. */
function toClientDetail(profile: Profile, date: string): AppointmentClientDetail {
  return {
    ...toClientSummary(profile),
    id: linkedId(profile),
    pronouns: nameOf(profile.pronouns),
    age: ageAtSession(dateOf(profile.dateOfBirth), date),
    alert: text(profile.alertNote),
    status: nameOf(profile.customStatus),
    since: dateOf(profile.dateAdded),
    email: text(profile.emailAddress),
    phone: text(profile.mobileTelephone) ?? text(profile.homeTelephone),
  };
}

function bookingContext(record: Appointment | AppointmentRow) {
  return {
    location: nameOf(record.location),
    group: nameOf(record.group),
  };
}

/** Keep the provider's order and leave a placeholder for each unreadable link. */
export function resolveLinked<Item>(ids: readonly (number | null)[], records: ReadonlyMap<number, Item>) {
  return ids.map((id) => id === null ? null : records.get(id) ?? null);
}

/** An unreadable client list shows one unavailable entry, never "No client linked". */
function clientIdsOf(record: Appointment | AppointmentRow) {
  return linkedIds(record.clients) ?? [null];
}

export type ScheduledBooking = {
  record: AppointmentRow;
  id: number | null;
  start: string;
  fields: AppointmentSchedule;
  clientIds: (number | null)[];
};

/** Both overview reads use full Perth days and order by the unrounded start time. */
export async function listBookings(zanda: ZandaTransport, since: string, until: string) {
  const dateFrom = `${since}T00:00:00`;
  const dateTo = `${until}T23:59:59`;
  const result = await zanda.listRecords(zanda.endpoints.appointments, {
    dateFrom, dateTo, isActive: "true", sort: "dateFrom:asc",
  });
  if (result.type === "failed") return result;

  const bookings: ScheduledBooking[] = [];
  for (const record of result.records) {
    if (!record.isActive) continue;
    // Withdrawn slots can lack a schedule. The endpoint rejects other missing schedules.
    const schedule = readSchedule(record);
    if (!schedule || schedule.start < dateFrom || schedule.start > dateTo) continue;
    bookings.push({ record, id: linkedId(record), ...schedule, clientIds: clientIdsOf(record) });
  }
  bookings.sort((a, b) => a.start.localeCompare(b.start));
  return { type: "loaded" as const, bookings };
}

export async function listUpcomingAppointments(
  zanda: ZandaTransport,
): Promise<{ type: "loaded"; appointments: UpcomingAppointment[] } | ZandaFailure> {
  const now = Date.now();
  const result = await listBookings(zanda, getPerthDateKey(new Date(now)),
    getPerthDateKey(new Date(now + overviewDaysAhead * 86_400_000)));
  if (result.type === "failed") return result;

  const scheduled = result.bookings.filter(({ fields }) => !withdrawnAttendanceStates.has(fields.attendanceState));
  const ids = scheduled.flatMap(({ clientIds }) => clientIds);
  const profiles = await zanda.getLinkedRecords(zanda.endpoints.profile, ids, toClientSummary);
  return {
    type: "loaded",
    appointments: scheduled.map(({ id, fields, record, clientIds }) => ({
      id, ...fields, ...bookingContext(record), clients: resolveLinked(clientIds, profiles),
    })),
  };
}

/** Verify the selected booking before following any links. The caller controls cache use. */
export async function readActiveBooking(zanda: ZandaTransport, id: number) {
  if (!isZandaId(id)) return zandaFailure("rejected");
  const result = await zanda.getRecord(zanda.endpoints.appointment, id);
  if (result.type === "failed") return result;

  const { record } = result;
  const schedule = readSchedule(record);
  if (linkedId(record) !== id || !record.isActive || !schedule) return zandaFailure("invalid_response");
  return {
    type: "loaded" as const, record, schedule, clientIds: clientIdsOf(record), invoiceLinks: linkedIds(record.invoices),
  };
}

/** Booking details, client alerts and invoices. The selected client's session note loads separately. */
export async function loadAppointment(
  zanda: ZandaTransport,
  id: number,
): Promise<{ type: "loaded"; appointment: AppointmentDetail } | ZandaFailure> {
  const result = await readActiveBooking(zanda, id);
  if (result.type === "failed") return result;

  const { record, schedule, clientIds, invoiceLinks } = result;
  const invoiceIds = invoiceLinks && [...new Set(invoiceLinks)];
  const [profiles, invoices] = await Promise.all([
    zanda.getLinkedRecords(zanda.endpoints.profile, clientIds, profile => toClientDetail(profile, schedule.fields.date)),
    zanda.getLinkedRecords(zanda.endpoints.invoice, invoiceIds ?? [], invoice => toAppointmentInvoice(invoice, id)),
  ]);

  return {
    type: "loaded",
    appointment: {
      id,
      ...schedule.fields,
      practitioner: nameOf(record.practitioner),
      ...bookingContext(record),
      reminder: typeof record.scheduleReminder === "boolean" ? record.scheduleReminder : null,
      recurring: isRecord(record.series),
      clients: resolveLinked(clientIds, profiles),
      invoices: invoiceIds && resolveLinked(invoiceIds, invoices),
    },
  };
}
