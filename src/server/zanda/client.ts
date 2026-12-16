import { loadBriefing } from "./briefing.ts";
import { loadBillingBatch, loadOutstanding } from "./billing.ts";
import {
  cents, dateOf, linkedId, linkedIds, nameOf, readSchedule, text, toZandaDateTime, withdrawnAttendanceStates,
} from "./records.ts";
import {
  overviewDaysAhead,
  parseZandaId,
  type AppointmentClientDetail,
  type AppointmentClientSummary,
  type AppointmentDetail,
  type AppointmentInvoice,
  type InvoiceStatus,
  type UpcomingAppointment,
} from "../../contracts/appointmentContract.ts";
import {
  createZandaTransport,
  isRecord,
  zandaFailure,
  type ZandaDependencies,
  type ZandaFailure,
  type ZandaRecord,
} from "./transport.ts";

function isLocation(item: unknown) {
  return isRecord(item) && isRecord(item.data)
    && typeof item.data.name === "string"
    && typeof item.data.serviceModality === "string"
    && typeof item.data.isActive === "boolean";
}

function toClientSummary(profile: ZandaRecord): AppointmentClientSummary {
  const givenName = text(profile.preferredName) ?? text(profile.firstName);
  return {
    name: [givenName, text(profile.lastName)].filter(Boolean).join(" ") || null,
    clientType: nameOf(profile.customCategory),
    timeZone: text(profile.timeZone),
  };
}

function bookingContext(record: ZandaRecord) {
  return {
    location: nameOf(record.location),
    group: nameOf(record.group),
    reminder: typeof record.scheduleReminder === "boolean" ? record.scheduleReminder : null,
  };
}

function ageAtSession(birth: string | null, date: string) {
  if (!birth || birth > date) return null;
  const years = Number(date.slice(0, 4)) - Number(birth.slice(0, 4));
  return years - (date.slice(5) < birth.slice(5) ? 1 : 0);
}

function toClientDetail(profile: ZandaRecord, date: string): AppointmentClientDetail {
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

function invoiceStatus(charges: number, paid: number): InvoiceStatus {
  const balance = charges - paid;
  if (balance < 0) return "Credit";
  if (balance === 0) return charges === 0 ? "No charge" : "Paid";
  return paid > 0 ? "Part paid" : "Unpaid";
}

/** Null when the invoice belongs to another appointment or its totals cannot be read. */
function toInvoice(invoice: ZandaRecord, appointmentId: number): AppointmentInvoice | null {
  if (invoice.appointment != null && linkedId(invoice.appointment) !== appointmentId) return null;
  if (invoice.isActive === false) return { status: "Deleted" };

  const charges = cents(invoice.totalCharges);
  const paid = cents(invoice.totalPayments);
  if (invoice.isActive !== true || charges === null || paid === null) return null;

  return {
    status: invoiceStatus(charges, paid),
    charges,
    paid,
    balance: charges - paid,
    number: typeof invoice.invoiceNumber === "number" ? String(invoice.invoiceNumber) : text(invoice.invoiceNumber),
    payer: text(invoice.payableBy) ?? nameOf(invoice.providedTo),
    issued: dateOf(invoice.invoiceDate),
    due: dateOf(invoice.invoiceDueDate),
    emailed: dateOf(invoice.emailedAt),
    items: Array.isArray(invoice.invoiceItems)
      ? invoice.invoiceItems.map(nameOf).filter((name): name is string => name !== null)
      : [],
  };
}

/** Keep the provider's order and leave a placeholder for each unreadable link. */
function resolveLinked<Item>(ids: readonly (number | null)[], records: ReadonlyMap<number, Item>) {
  return ids.map((id) => id === null ? null : records.get(id) ?? null);
}

/**
 * Named, read-only Zanda operations for Vive. The practice key can also change records, so callers
 * get no way to choose a URL, method, header or query.
 */
export function createZandaClient(dependencies: ZandaDependencies) {
  return {
    /** Confirms the key can read practice locations, without keeping any location data. */
    async checkConnection(): Promise<{ type: "connected" } | ZandaFailure> {
      const result = await createZandaTransport(dependencies).getPage("locations", 1);
      if (result.type === "failed") return result;
      return result.page.items.every(isLocation) ? { type: "connected" } : zandaFailure("invalid_response");
    },

    /** Full Perth calendar days, including earlier today and the next seven days. */
    async listUpcomingAppointments(
      { includeRaw = false } = {},
    ): Promise<{ type: "loaded"; appointments: UpcomingAppointment[] } | ZandaFailure> {
      const zanda = createZandaTransport(dependencies);
      const now = Date.now();
      const dateFrom = toZandaDateTime(now).slice(0, 10) + "T00:00:00";
      const dateTo = toZandaDateTime(now + overviewDaysAhead * 86_400_000).slice(0, 10) + "T23:59:59";
      const result = await zanda.listRecords("appointments", {
        dateFrom, dateTo, isActive: "true", sort: "dateFrom:asc",
      });
      if (result.type === "failed") return result;

      const scheduled = [];
      for (const record of result.records) {
        const { isActive, attendanceState } = record;
        if (typeof isActive !== "boolean" || typeof attendanceState !== "string") return zandaFailure("invalid_response");
        if (!isActive || withdrawnAttendanceStates.has(attendanceState)) continue;

        const schedule = readSchedule(record);
        if (!schedule) return zandaFailure("invalid_response");

        // Keep only appointments that start inside the window, whatever Zanda's filter matched.
        if (schedule.start < dateFrom || schedule.start > dateTo) continue;

        scheduled.push({
          start: schedule.start,
          clientIds: linkedIds(record.clients) ?? [],
          appointment: {
            id: parseZandaId(record.id), ...schedule.fields, ...bookingContext(record), ...(includeRaw ? { raw: record } : {}),
          },
        });
      }
      scheduled.sort((a, b) => a.start.localeCompare(b.start));

      const ids = scheduled.flatMap(({ clientIds }) => clientIds);
      const profiles = await zanda.getLinkedRecords("client-profiles", ids, toClientSummary);
      return {
        type: "loaded",
        appointments: scheduled.map(({ appointment, clientIds }) => ({
          ...appointment,
          clients: resolveLinked(clientIds, profiles),
        })),
      };
    },

    /** Booking details, client alerts and invoices. The selected client's session note loads separately. */
    async getAppointment(id: number): Promise<{ type: "loaded"; appointment: AppointmentDetail } | ZandaFailure> {
      // The ID becomes part of the request path.
      if (typeof id !== "number" || parseZandaId(id) !== id) return zandaFailure("rejected");

      const zanda = createZandaTransport(dependencies);
      const result = await zanda.getRecord("appointments", id);
      if (result.type === "failed") return result;

      const { record } = result;
      const schedule = readSchedule(record);
      if (parseZandaId(record.id) !== id || record.isActive !== true || !schedule) {
        return zandaFailure("invalid_response");
      }

      const clientIds = linkedIds(record.clients) ?? [];
      const invoiceLinks = linkedIds(record.invoices);
      const invoiceIds = invoiceLinks && [...new Set(invoiceLinks)];
      const [profiles, invoices] = await Promise.all([
        zanda.getLinkedRecords("client-profiles", clientIds, profile => toClientDetail(profile, schedule.fields.date)),
        zanda.getLinkedRecords("invoices", invoiceIds ?? [], (invoice) => toInvoice(invoice, id)),
      ]);

      return {
        type: "loaded",
        appointment: {
          id,
          ...schedule.fields,
          practitioner: nameOf(record.practitioner),
          ...bookingContext(record),
          recurring: isRecord(record.series),
          clients: resolveLinked(clientIds, profiles),
          invoices: invoiceIds && resolveLinked(invoiceIds, invoices),
        },
      };
    },

    getBriefing(appointmentId: number, clientId: number) {
      return loadBriefing(createZandaTransport(dependencies), appointmentId, clientId);
    },

    getBillingStatus(cursor?: string) {
      return loadBillingBatch(createZandaTransport(dependencies), { cursor });
    },

    getOutstanding() {
      return loadOutstanding(createZandaTransport(dependencies));
    },
  };
}

export type ZandaClient = ReturnType<typeof createZandaClient>;
