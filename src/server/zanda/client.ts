import { validateHeaderValue } from "node:http";
import { getPerthDateKey, isAnalyticsDateKey } from "../../contracts/analyticsContract.ts";
import { getMediaType } from "../request-body.ts";

const baseUrl = "https://zandaapi.zandahealth.com/api/v1";
const mediaType = "application/vnd.zandaapi+json";
const timeoutMs = 5_000;
const maxPages = 10;
const timeZone = "Australia/Perth";

type ZandaDependencies = {
  apiKey: string | undefined;
  fetch: typeof globalThis.fetch;
};

type ZandaFailure =
  | { type: "failed"; reason: "rate_limited"; retryAfterSeconds?: number }
  | {
      type: "failed";
      reason: "configuration" | "access" | "timeout" | "unavailable" | "rejected" | "invalid_response";
    };

export type ZandaConnectionResult = { type: "connected" } | ZandaFailure;

type AppointmentClient = {
  name: string | null;
  clientType: string | null;
  timeZone: string | null;
};

export type UpcomingAppointment = {
  id: number | null;
  date: string;
  startAt: string;
  endAt: string;
  clients: (AppointmentClient | null)[];
  attendanceState: string;
  flag: string | null;
  raw?: Record<string, unknown>;
};

type ListResult =
  | { type: "loaded"; records: Record<string, unknown>[] }
  | { type: "failed"; reason: "page_limit" }
  | ZandaFailure;

type Page = { type: "page"; items: unknown[]; hasNextPage: boolean; nextCursor: unknown };
const invalidResponse = { type: "failed", reason: "invalid_response" } as const;

function isUsableKey(value: string | undefined): value is string {
  if (!value?.trim()) return false;

  try {
    validateHeaderValue("X-API-Key", value);
    return true;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function zandaId(value: unknown) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : value;
  return typeof id === "number" && Number.isInteger(id) && id > 0 && id <= 2_147_483_647 ? id : null;
}

function recordId(record: unknown) {
  return isRecord(record) ? zandaId(record.id) : null;
}

function field(value: unknown) {
  return typeof value === "string" ? value.trim() || null : null;
}

function nameOf(value: unknown) {
  return isRecord(value) ? field(value.name) : null;
}

function dateField(value: unknown) {
  const date = field(value)?.slice(0, 10);
  return isAnalyticsDateKey(date) ? date : null;
}

function appointmentClient(profile: Record<string, unknown>): AppointmentClient {
  const given = field(profile.preferredName) ?? field(profile.firstName);
  return {
    name: [given, field(profile.lastName)].filter(Boolean).join(" ") || null,
    clientType: nameOf(profile.customCategory),
    timeZone: field(profile.timeZone),
  };
}

function clientDetails(profile: Record<string, unknown>) {
  return {
    ...appointmentClient(profile),
    status: nameOf(profile.customStatus),
    since: dateField(profile.dateAdded),
    email: field(profile.emailAddress),
    phone: field(profile.mobileTelephone) ?? field(profile.homeTelephone),
  };
}

function cents(value: unknown) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const amount = String(value).trim();
  if (!/^-?\d+(\.\d{1,2}0*)?$/.test(amount)) return null;
  const result = Math.round(Number(amount) * 100);
  return Number.isSafeInteger(result) ? result : null;
}

function invoiceDetails(invoice: Record<string, unknown>, appointmentId: number) {
  if (invoice.appointment != null && recordId(invoice.appointment) !== appointmentId) return null;
  if (invoice.isActive === false) return { status: "Deleted" } as const;
  const charges = cents(invoice.totalCharges);
  const paid = cents(invoice.totalPayments);
  if (invoice.isActive !== true || charges === null || paid === null) return null;
  const balance = charges - paid;
  const status = balance < 0 ? "Credit"
    : balance === 0 ? (charges === 0 ? "No charge" : "Paid")
    : paid > 0 ? "Part paid" : "Unpaid";
  return {
    status, charges, paid, balance,
    number: typeof invoice.invoiceNumber === "number" ? String(invoice.invoiceNumber) : field(invoice.invoiceNumber),
    payer: field(invoice.payableBy) ?? nameOf(invoice.providedTo),
    issued: dateField(invoice.invoiceDate),
    due: dateField(invoice.invoiceDueDate),
    emailed: dateField(invoice.emailedAt),
    items: Array.isArray(invoice.invoiceItems) ? invoice.invoiceItems.map(nameOf).filter(Boolean) : [],
  } as const;
}

export type AppointmentDetail = Omit<UpcomingAppointment, "clients" | "raw"> & {
  practitioner: string | null;
  location: string | null;
  group: string | null;
  recurring: boolean;
  reminder: boolean | null;
  clients: (ReturnType<typeof clientDetails> | null)[];
  invoices: ReturnType<typeof invoiceDetails>[] | null;
};

function perthDateTime(date: Date) {
  return `${getPerthDateKey(date)}T${date.toLocaleTimeString("en-GB", { timeZone })}`;
}

function isClockTime(value: unknown): value is string {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/.test(value);
}

function parsePage(value: unknown, requestedSize: number): Page | ZandaFailure {
  if (!isRecord(value)) return invalidResponse;

  const { pageSize, hasNextPage, items, nextCursor } = value;
  const size = typeof pageSize === "string" && /^\d+$/.test(pageSize) ? Number(pageSize) : pageSize;
  if (
    typeof size !== "number" || !Number.isInteger(size) || size < 1 || size > requestedSize
    || typeof hasNextPage !== "boolean"
    || !Array.isArray(items)
    || items.length > size
  ) return invalidResponse;

  return { type: "page", items, hasNextPage, nextCursor };
}

function isLocation(item: unknown): boolean {
  if (!isRecord(item) || !isRecord(item.data)) return false;

  const { name, serviceModality, isActive } = item.data;
  return typeof name === "string" && typeof serviceModality === "string" && typeof isActive === "boolean";
}

function classifyHttpFailure(response: Response): ZandaFailure {
  const { status } = response;
  if (status === 401 || status === 403) return { type: "failed", reason: "access" };
  if (status === 429) {
    const delay = response.headers.get("retry-after");
    if (delay && /^\d+$/.test(delay) && Number.isSafeInteger(Number(delay))) {
      return { type: "failed", reason: "rate_limited", retryAfterSeconds: Number(delay) };
    }
    return { type: "failed", reason: "rate_limited" };
  }
  if (status >= 500) return { type: "failed", reason: "unavailable" };
  return { type: "failed", reason: "rejected" };
}

export function createZandaClient({ apiKey, fetch }: ZandaDependencies) {
  async function getJson(url: URL): Promise<{ type: "loaded"; body: unknown } | ZandaFailure> {
    if (!isUsableKey(apiKey)) return { type: "failed", reason: "configuration" };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url.href, {
        method: "GET",
        headers: {
          Accept: mediaType,
          "X-API-Key": apiKey,
          "X-Time-Zone": timeZone,
        },
        cache: "no-store",
        redirect: "manual",
        signal: controller.signal,
      });

      if (response.status !== 200) return classifyHttpFailure(response);
      if (getMediaType(response.headers.get("content-type") ?? "") !== mediaType) return invalidResponse;

      return { type: "loaded", body: await response.json() };
    } catch (error) {
      if (controller.signal.aborted) return { type: "failed", reason: "timeout" };
      if (error instanceof SyntaxError) return invalidResponse;
      return { type: "failed", reason: "unavailable" };
    } finally {
      clearTimeout(timer);
      // Stop any unread response body without decoding or logging provider errors.
      controller.abort();
    }
  }

  async function getPage(
    resource: "locations" | "appointments",
    pageSize: number,
    cursor?: string,
    filters: Record<string, string> = {},
  ): Promise<Page | ZandaFailure> {
    const url = new URL(`${baseUrl}/${resource}`);
    url.search = new URLSearchParams(filters).toString();
    url.searchParams.set("pageSize", String(pageSize));
    if (cursor) url.searchParams.set("cursor", cursor);
    const result = await getJson(url);
    return result.type === "failed" ? result : parsePage(result.body, pageSize);
  }

  async function getRelated<T>(
    resource: "client-profiles" | "invoices",
    references: (number | null)[],
    project: (data: Record<string, unknown>) => T,
  ) {
    const ids = [...new Set(references.filter(id => id !== null))];
    const records = new Map<number, T>();
    const batchSize = 4;
    for (let start = 0; start < ids.length; start += batchSize) {
      let stop = false;
      await Promise.all(ids.slice(start, start + batchSize).map(async (id) => {
        const result = await getJson(new URL(`${baseUrl}/${resource}/${id}`));
        if (result.type === "failed") {
          if (result.reason === "rate_limited" || result.reason === "access") stop = true;
          return;
        }
        if (!isRecord(result.body) || !isRecord(result.body.data)) return;
        const data = result.body.data;
        if (data.id !== undefined && recordId(data) !== id) return;
        records.set(id, project(data));
      }));
      if (stop) break;
    }
    return records;
  }

  async function getAppointments(filters: Record<string, string>): Promise<ListResult> {
    const records: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    let cursor: string | undefined;

    for (let index = 0; index < maxPages; index += 1) {
      const page = await getPage("appointments", 100, cursor, filters);
      if (page.type === "failed") return page;
      for (const item of page.items) {
        if (!isRecord(item) || !isRecord(item.data)) return invalidResponse;
        records.push(item.data);
      }
      if (!page.hasNextPage) return { type: "loaded", records };
      const next = page.nextCursor;
      if (typeof next !== "string" || !next.trim() || seen.has(next)) return invalidResponse;
      seen.add(next);
      cursor = next;
    }
    return { type: "failed", reason: "page_limit" };
  }

  return {
    async checkConnection(): Promise<ZandaConnectionResult> {
      const page = await getPage("locations", 1);
      if (page.type === "failed") return page;
      return page.items.every(isLocation) ? { type: "connected" } : invalidResponse;
    },

    async getAppointment(id: number) {
      if (!zandaId(id)) return invalidResponse;
      const result = await getJson(new URL(`${baseUrl}/appointments/${id}`));
      if (result.type === "failed") return result;
      if (!isRecord(result.body) || !isRecord(result.body.data)) return invalidResponse;
      const data = result.body.data;
      const { date, startAt, endAt, attendanceState } = data;
      if (
        recordId(data) !== id || data.isActive !== true || typeof attendanceState !== "string"
        || !isAnalyticsDateKey(date) || !isClockTime(startAt) || !isClockTime(endAt)
      ) return invalidResponse;

      const clientIds = Array.isArray(data.clients) ? data.clients.map(recordId) : [];
      const invoiceIds = Array.isArray(data.invoices) ? [...new Set(data.invoices.map(recordId))] : [];
      const [clients, invoices] = await Promise.all([
        getRelated("client-profiles", clientIds, clientDetails),
        getRelated("invoices", invoiceIds, invoice => invoiceDetails(invoice, id)),
      ]);
      const appointment: AppointmentDetail = {
        id, date, startAt: startAt.slice(0, 5), endAt: endAt.slice(0, 5), attendanceState,
        flag: field(data.flag),
        practitioner: nameOf(data.practitioner),
        location: nameOf(data.location),
        group: nameOf(data.group),
        recurring: isRecord(data.series),
        reminder: typeof data.scheduleReminder === "boolean" ? data.scheduleReminder : null,
        clients: clientIds.map(id => id === null ? null : clients.get(id) ?? null),
        invoices: Array.isArray(data.invoices) || data.invoices === null
          ? invoiceIds.map(id => id === null ? null : invoices.get(id) ?? null)
          : null,
      };
      return { type: "loaded" as const, appointment };
    },

    async listUpcomingAppointments({ includeRaw = false } = {}) {
      const now = Date.now();
      const dateFrom = perthDateTime(new Date(now));
      // Zanda includes both endpoints and accepts whole seconds in the requested time zone.
      const dateTo = perthDateTime(new Date(now + 7 * 86_400_000 - 1_000));
      const result = await getAppointments({ dateFrom, dateTo, isActive: "true", sort: "dateFrom:asc" });
      if (result.type === "failed") return result;

      const scheduled = [];
      for (const record of result.records) {
        const { date, startAt, endAt, attendanceState, isActive, flag } = record;
        if (typeof isActive !== "boolean" || typeof attendanceState !== "string") return invalidResponse;
        if (!isActive || ["Cancelled", "Late Cancellation", "Rescheduled"].includes(attendanceState)) continue;
        if (!isAnalyticsDateKey(date) || !isClockTime(startAt) || !isClockTime(endAt)) return invalidResponse;

        const start = `${date}T${startAt.slice(0, 8).padEnd(8, ":00")}`;
        if (start < dateFrom || start > dateTo) continue;
        scheduled.push({
          id: recordId(record),
          date,
          startAt: startAt.slice(0, 5),
          endAt: endAt.slice(0, 5),
          clientIds: Array.isArray(record.clients) ? record.clients.map(recordId) : [],
          attendanceState,
          flag: typeof flag === "string" ? flag : null,
          ...(includeRaw ? { raw: record } : {}),
        });
      }
      scheduled.sort((a, b) => a.date.localeCompare(b.date) || a.startAt.localeCompare(b.startAt));
      const ids = scheduled.flatMap(({ clientIds }) => clientIds);
      const clients = await getRelated("client-profiles", ids, appointmentClient);
      const appointments: UpcomingAppointment[] = scheduled.map(({ clientIds, ...appointment }) => ({
        ...appointment,
        clients: clientIds.map(id => id === null ? null : clients.get(id) ?? null),
      }));
      return { type: "loaded" as const, appointments };
    },
  };
}
