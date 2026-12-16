import { getPerthDateKey } from "../../../contracts/analyticsContract.ts";
import type {
  AppointmentClientDetail, AppointmentClientSummary, AppointmentResponse, UpcomingResponse,
} from "../../../contracts/appointmentContract.ts";
import type { AppointmentInvoice } from "../../../contracts/billingContract.ts";
import { invoiceStatus } from "../../../utils/invoice.ts";
import { overviewDaysAhead, withdrawnAttendanceStates } from "../../../utils/session.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Invoice } from "../endpoints/invoices.ts";
import type { Profile } from "../endpoints/profiles.ts";
import { zandaFailure, type Result } from "../errors.ts";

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

export async function listUpcomingAppointments(zanda: ZandaResources): Promise<Result<UpcomingResponse>> {
  const now = Date.now();
  const result = await zanda.appointments.list({
    since: getPerthDateKey(new Date(now)),
    until: getPerthDateKey(new Date(now + overviewDaysAhead * 86_400_000)),
  });
  if (result.type === "failed") return result;
  const scheduled = result.records.filter(({ fields }) => !withdrawnAttendanceStates.has(fields.attendanceState));
  const profiles = await zanda.profiles.getMany(scheduled.flatMap(({ clientIds }) => clientIds));
  return {
    type: "loaded",
    appointments: scheduled.map(({ id, fields, location, clientIds }) => ({
      id, ...fields, location, clients: resolveLinked(clientIds, profiles, toClientSummary),
    })),
  };
}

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
