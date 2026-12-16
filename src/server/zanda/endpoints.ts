import { createRequestCache, type CachePolicy } from "./cache.ts";
import {
  isAppointment, isForm, isInvoice, isListedNote, isLocation, isNote, isNoteDetail, isPage, isProfile,
  isResource, isScheduledAppointment, type Page, type RecordGuard, type Resource,
} from "./contracts.ts";
import { invoiceNumber, isReadableInvoice } from "./invoices.ts";
import { linkedId, linkedIds, text, type ZandaRecord } from "./records.ts";
import type { ZandaFailure } from "./transport.ts";

export type ResponseBody<T> = { type: "loaded"; body: T } | ZandaFailure;

export type Endpoint<T> = {
  path: string;
  accepts: (body: unknown, idOrSize: number) => body is T;
  cache?: ReturnType<typeof createRequestCache<ResponseBody<T>>>;
  reusable: (body: T) => boolean;
};

function record<T extends ZandaRecord>(
  path: string, guard: RecordGuard<T>, policy?: CachePolicy, reusable: (row: T) => boolean = () => true,
): Endpoint<Resource<T>> {
  return {
    path,
    accepts: (body, id): body is Resource<T> => isResource(body, guard, id),
    cache: policy && createRequestCache(policy),
    reusable: ({ data }) => linkedId(data) !== null && reusable(data),
  };
}

function collection<T extends ZandaRecord>(
  path: string, guard: RecordGuard<T>, policy?: CachePolicy, reusable: (row: T) => boolean = () => true,
): Endpoint<Page<T>> {
  return {
    path,
    accepts: (body, size): body is Page<T> => isPage(body, guard, size),
    cache: policy && createRequestCache(policy),
    // A cursor walk should never stitch together snapshots from different loads.
    reusable: page => !page.hasNextPage && page.items.every(({ data }) => reusable(data)),
  };
}

function validLinks(value: unknown) {
  return linkedIds(value)?.every(id => id !== null) === true;
}

/** An absent link is usable. A present one needs an ID. */
function validOptionalLink(value: unknown) {
  return value == null || linkedId(value) !== null;
}

/** Construct once per client. Omitting a policy keeps the endpoint entirely outside the cache. */
export function createZandaEndpoints() {
  const endpoints = {
    profile: record("client-profiles", isProfile, { ttlSeconds: 120, maxEntries: 100 },
      row => [row.firstName, row.preferredName, row.lastName].some(text)),
    appointment: record("appointments", isAppointment, { ttlSeconds: 15, maxEntries: 32 },
      row => row.isActive === true && validLinks(row.clients) && validLinks(row.invoices)),
    appointments: collection("appointments", isScheduledAppointment, { ttlSeconds: 30, maxEntries: 4 },
      row => linkedId(row) !== null && validLinks(row.clients)),
    invoice: record("invoices", isInvoice, { ttlSeconds: 30, maxEntries: 64 },
      row => isReadableInvoice(row) && validOptionalLink(row.appointment)),
    invoices: collection("invoices", isInvoice, { ttlSeconds: 60, maxEntries: 4 },
      row => isReadableInvoice(row) && invoiceNumber(row) !== null && validOptionalLink(row.appointment)),
    locations: collection("locations", isLocation),
    forms: collection("forms", isForm),
    notes: collection("notes", isNote),
    recentNotes: collection("notes", isListedNote),
    note: record("notes", isNoteDetail),
  };

  function clear() {
    for (const endpoint of Object.values(endpoints)) endpoint.cache?.clear();
  }

  return { ...endpoints, clear };
}
