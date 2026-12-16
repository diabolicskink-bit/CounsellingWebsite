import { listUpcomingAppointments, loadAppointment } from "./appointments.ts";
import { loadBillingBatch, loadOutstanding } from "./billing.ts";
import { loadClientFile, loadClientNote } from "./clientFile.ts";
import type { ZandaFailure } from "./contracts.ts";
import { loadPracticeReview } from "./review.ts";
import { createZandaConnection, createZandaTransport, type ZandaDependencies } from "./transport.ts";

/** Refresh bypasses completed cache entries for this read and its linked records. */
type ReadOptions = { refresh?: boolean };

/**
 * Named, read-only Zanda operations for Vive. The practice key can also change records, so callers
 * get no way to choose a URL, method, header or query. Each call gets its own transport, sharing
 * this client's rate limit and caches.
 */
export function createZandaClient(dependencies: ZandaDependencies) {
  const connection = createZandaConnection(dependencies);
  const read = (options?: ReadOptions) => createZandaTransport(connection, options?.refresh ? "refresh" : "normal");
  const uncached = () => createZandaTransport(connection, "bypass");

  return {
    clearCache: connection.endpoints.clear,

    /** Confirms the key can read practice locations, without keeping any location data. */
    async checkConnection(): Promise<{ type: "connected" } | ZandaFailure> {
      const zanda = uncached();
      const result = await zanda.getPage(zanda.endpoints.locations, 1);
      return result.type === "failed" ? result : { type: "connected" };
    },

    listUpcomingAppointments: (options?: ReadOptions) => listUpcomingAppointments(read(options)),

    getAppointment: (id: number, options?: ReadOptions) => loadAppointment(read(options), id),

    /** Always live: membership must be verified before any client-specific read. */
    getClientFile: (appointmentId: number, clientId: number) => loadClientFile(uncached(), appointmentId, clientId),

    getClientNote: (appointmentId: number, clientId: number, noteId: number) =>
      loadClientNote(uncached(), appointmentId, clientId, noteId),

    getBillingStatus: (cursor?: string, options?: ReadOptions) => loadBillingBatch(read(options), { cursor }),

    getOutstanding: (options?: ReadOptions) => loadOutstanding(read(options)),

    getPracticeReview: (options?: ReadOptions) => loadPracticeReview(read(options)),
  };
}

export type ZandaClient = ReturnType<typeof createZandaClient>;
