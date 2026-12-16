import { isAnalyticsDateKey } from "../../contracts/analyticsContract.ts";
import {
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
  zandaTimeZone,
  type ZandaDependencies,
  type ZandaFailure,
  type ZandaRecord,
} from "./transport.ts";

const upcomingWindowMs = 7 * 86_400_000;
/** Bookings in these states no longer occupy their slot. */
const withdrawnAttendanceStates = new Set(["Cancelled", "Late Cancellation", "Rescheduled"]);
const clockTimePattern = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/;

const zandaDateTimeFormat = new Intl.DateTimeFormat("en-AU", {
  timeZone: zandaTimeZone,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** The offset-free local date-time Zanda expects in filters, for example `2027-01-01T09:00:00`. */
function toZandaDateTime(time: number) {
  const parts = zandaDateTimeFormat.formatToParts(time);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}:${part("second")}`;
}

/** A trimmed, non-empty string, or null. */
function text(value: unknown) {
  return typeof value === "string" ? value.trim() || null : null;
}

/** The name of a linked object such as `{ id, name }`. */
function nameOf(value: unknown) {
  return isRecord(value) ? text(value.name) : null;
}

/** The date part of a Zanda date or date-time. */
function dateOf(value: unknown) {
  const date = text(value)?.slice(0, 10);
  return isAnalyticsDateKey(date) ? date : null;
}

function linkedId(value: unknown) {
  return isRecord(value) ? parseZandaId(value.id) : null;
}

/** Zanda sends null for an empty collection. A missing or malformed collection is unknown. */
function linkedIds(value: unknown) {
  if (value === null) return [];
  return Array.isArray(value) ? value.map(linkedId) : null;
}

function cents(value: unknown) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const amount = String(value).trim();
  if (!/^-?\d+(\.\d{1,2}0*)?$/.test(amount)) return null;
  const result = Math.round(Number(amount) * 100);
  return Number.isSafeInteger(result) ? result : null;
}

function isClockTime(value: unknown): value is string {
  return typeof value === "string" && clockTimePattern.test(value);
}

/** Keep seconds for filtering and sorting, even though the dashboard displays minutes. */
function readSchedule(record: ZandaRecord) {
  const { date, startAt, endAt, attendanceState } = record;
  if (typeof attendanceState !== "string" || !isAnalyticsDateKey(date) || !isClockTime(startAt) || !isClockTime(endAt)) {
    return null;
  }
  const startTime = startAt.length === 5 ? `${startAt}:00` : startAt.slice(0, 8);
  return {
    start: `${date}T${startTime}`,
    fields: { date, startAt: startAt.slice(0, 5), endAt: endAt.slice(0, 5), attendanceState, flag: text(record.flag) },
  };
}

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

function toClientDetail(profile: ZandaRecord): AppointmentClientDetail {
  return {
    ...toClientSummary(profile),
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

    /** Active appointments starting in the next seven days, with each client's display summary. */
    async listUpcomingAppointments(
      { includeRaw = false } = {},
    ): Promise<{ type: "loaded"; appointments: UpcomingAppointment[] } | ZandaFailure> {
      const zanda = createZandaTransport(dependencies);
      const now = Date.now();
      const dateFrom = toZandaDateTime(now);
      // Zanda includes both endpoints and accepts whole seconds in the requested time zone.
      const dateTo = toZandaDateTime(now + upcomingWindowMs - 1_000);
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
          appointment: { id: parseZandaId(record.id), ...schedule.fields, ...(includeRaw ? { raw: record } : {}) },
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

    /** One active appointment with its clients' details and its invoices. Notes are never returned. */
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
        zanda.getLinkedRecords("client-profiles", clientIds, toClientDetail),
        zanda.getLinkedRecords("invoices", invoiceIds ?? [], (invoice) => toInvoice(invoice, id)),
      ]);

      return {
        type: "loaded",
        appointment: {
          id,
          ...schedule.fields,
          practitioner: nameOf(record.practitioner),
          location: nameOf(record.location),
          group: nameOf(record.group),
          recurring: isRecord(record.series),
          reminder: typeof record.scheduleReminder === "boolean" ? record.scheduleReminder : null,
          clients: resolveLinked(clientIds, profiles),
          invoices: invoiceIds && resolveLinked(invoiceIds, invoices),
        },
      };
    },
  };
}

export type ZandaClient = ReturnType<typeof createZandaClient>;
