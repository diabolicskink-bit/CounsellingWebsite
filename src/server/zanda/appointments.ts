import { getPerthDateKey } from "../../contracts/analyticsContract.ts";
import {
  isZandaId,
  overviewDaysAhead,
  parseZandaId,
  withdrawnAttendanceStates,
  type AppointmentClientDetail,
  type AppointmentClientSummary,
  type AppointmentDetail,
  type UpcomingAppointment,
} from "../../contracts/appointmentContract.ts";
import type { Appointment, AppointmentRow, Profile } from "./contracts.ts";
import { toAppointmentInvoice } from "./invoices.ts";
import { dateOf, isRecord, linkedIds, nameOf, readSchedule, text } from "./records.ts";
import { zandaFailure, type ZandaFailure, type ZandaTransport } from "./transport.ts";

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
    id: parseZandaId(profile.id),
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
function resolveLinked<Item>(ids: readonly (number | null)[], records: ReadonlyMap<number, Item>) {
  return ids.map((id) => id === null ? null : records.get(id) ?? null);
}

/** An unreadable client list shows one unavailable entry, never "No client linked". */
export function clientIdsOf(record: Appointment | AppointmentRow) {
  return linkedIds(record.clients) ?? [null];
}

/** Full Perth calendar days, from the start of today through the end of the same weekday next week. */
export async function listUpcomingAppointments(
  zanda: ZandaTransport,
): Promise<{ type: "loaded"; appointments: UpcomingAppointment[] } | ZandaFailure> {
  const now = Date.now();
  const dateFrom = `${getPerthDateKey(new Date(now))}T00:00:00`;
  const dateTo = `${getPerthDateKey(new Date(now + overviewDaysAhead * 86_400_000))}T23:59:59`;
  const result = await zanda.listRecords(zanda.endpoints.appointments, {
    dateFrom, dateTo, isActive: "true", sort: "dateFrom:asc",
  });
  if (result.type === "failed") return result;

  const scheduled = [];
  for (const record of result.records) {
    if (!record.isActive || withdrawnAttendanceStates.has(record.attendanceState)) continue;

    const schedule = readSchedule(record);
    if (!schedule) return zandaFailure("invalid_response");

    // Keep only appointments that start inside the window, whatever Zanda's filter matched.
    if (schedule.start < dateFrom || schedule.start > dateTo) continue;

    scheduled.push({
      start: schedule.start,
      clientIds: clientIdsOf(record),
      appointment: { id: parseZandaId(record.id), ...schedule.fields, ...bookingContext(record) },
    });
  }
  scheduled.sort((a, b) => a.start.localeCompare(b.start));

  const ids = scheduled.flatMap(({ clientIds }) => clientIds);
  const profiles = await zanda.getLinkedRecords(zanda.endpoints.profile, ids, toClientSummary);
  return {
    type: "loaded",
    appointments: scheduled.map(({ appointment, clientIds }) => ({
      ...appointment,
      clients: resolveLinked(clientIds, profiles),
    })),
  };
}

/** Booking details, client alerts and invoices. The selected client's session note loads separately. */
export async function loadAppointment(
  zanda: ZandaTransport,
  id: number,
): Promise<{ type: "loaded"; appointment: AppointmentDetail } | ZandaFailure> {
  // The ID becomes part of the request path.
  if (!isZandaId(id)) return zandaFailure("rejected");

  const result = await zanda.getRecord(zanda.endpoints.appointment, id);
  if (result.type === "failed") return result;

  const { record } = result;
  const schedule = readSchedule(record);
  if (parseZandaId(record.id) !== id || record.isActive !== true || !schedule) {
    return zandaFailure("invalid_response");
  }

  const clientIds = clientIdsOf(record);
  const invoiceLinks = linkedIds(record.invoices);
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
