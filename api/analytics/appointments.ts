import { isBillingCursor } from "../../src/contracts/billingContract.ts";
import {
  billingCursorHeader, parseZandaId, zandaRefreshHeader, type AppointmentsApiFailure,
} from "../../src/contracts/zandaContract.ts";
import type { AnalyticsRequest, AnalyticsResponse } from "../../src/server/reporting/request.ts";
import { createZandaClient, type ZandaClient } from "../../src/server/zanda/client.ts";
import type { ZandaFailure } from "../../src/server/zanda/contracts.ts";

type AppointmentsRequest = AnalyticsRequest & { headers?: Record<string, string | string[] | undefined> };

type AppointmentsSelection =
  | { type: "upcoming" }
  | { type: "review" }
  | { type: "outstanding" }
  | { type: "billing"; cursor?: string }
  | { type: "appointment"; id: number }
  | { type: "client"; id: number; clientId: number }
  | { type: "note"; id: number; clientId: number; noteId: number };

/**
 * Each view has one exact query shape, matching `appointmentsApiUrls`. A billing continuation
 * carries its cursor in a header. Client membership is checked against Zanda, not here.
 */
function getSelection(query: AnalyticsRequest["query"] = {}, cursor: unknown): AppointmentsSelection | null {
  const keys = Object.keys(query).sort().join("&");
  if (cursor !== undefined && keys !== "billing") return null;

  switch (keys) {
    case "":
      return { type: "upcoming" };
    case "review":
      return query.review === "1" ? { type: "review" } : null;
    case "outstanding":
      return query.outstanding === "1" ? { type: "outstanding" } : null;
    case "billing":
      if (query.billing !== "1") return null;
      if (cursor === undefined) return { type: "billing" };
      return isBillingCursor(cursor) ? { type: "billing", cursor } : null;
    case "id": {
      const id = parseZandaId(query.id);
      return id ? { type: "appointment", id } : null;
    }
    case "client&id": {
      const id = parseZandaId(query.id);
      const clientId = parseZandaId(query.client);
      return id && clientId ? { type: "client", id, clientId } : null;
    }
    case "client&id&note": {
      const id = parseZandaId(query.id);
      const clientId = parseZandaId(query.client);
      const noteId = parseZandaId(query.note);
      return id && clientId && noteId ? { type: "note", id, clientId, noteId } : null;
    }
    default:
      return null;
  }
}

function sendFailure(response: AnalyticsResponse, status: number, body: AppointmentsApiFailure) {
  return response.status(status).json(body);
}

/** Only the failure category reaches the owner; provider detail never leaves the Zanda client. */
async function send<Loaded extends { type: "loaded" }>(
  response: AnalyticsResponse,
  pending: Promise<Loaded | ZandaFailure>,
  toBody: (result: Loaded) => unknown,
) {
  const result = await pending;
  if (result.type === "failed") {
    const status = result.reason === "configuration" ? 503 : 502;
    return sendFailure(response, status, { error: "Appointments are unavailable.", reason: result.reason });
  }
  return response.status(200).json(toBody(result));
}

/** Reuse one client per warm handler. Never carry cached records across a key change. */
function configuredClientProvider() {
  let configured: { apiKey?: string; client: ZandaClient } | undefined;
  return () => {
    const apiKey = process.env.ZANDA_API_KEY;
    if (!configured || configured.apiKey !== apiKey) {
      configured?.client.clearCache();
      configured = { apiKey, client: createZandaClient({ apiKey, fetch: globalThis.fetch }) };
    }
    return configured.client;
  };
}

export function createAppointmentsHandler(getClient: () => ZandaClient = configuredClientProvider()) {
  return async function handler(request: AppointmentsRequest, response: AnalyticsResponse) {
    response.setHeader("Cache-Control", "private, no-store");
    if (request.method !== "GET") {
      response.setHeader("Allow", "GET");
      return sendFailure(response, 405, { error: "Method not allowed." });
    }

    const selection = getSelection(request.query, request.headers?.[billingCursorHeader]);
    const refresh = request.headers?.[zandaRefreshHeader];
    if (!selection || (refresh !== undefined && refresh !== "1")) {
      return sendFailure(response, 400, { error: "Invalid appointment request." });
    }

    const options = { refresh: refresh === "1" };
    const client = getClient();
    switch (selection.type) {
      case "upcoming":
        return send(response, client.listUpcomingAppointments(options), ({ appointments }) => ({ appointments }));
      case "appointment":
        return send(response, client.getAppointment(selection.id, options), ({ appointment }) => ({ appointment }));
      case "client":
        return send(response, client.getClientFile(selection.id, selection.clientId), ({ file }) => ({ file }));
      case "note":
        return send(response, client.getClientNote(selection.id, selection.clientId, selection.noteId),
          ({ note }) => ({ note }));
      case "billing":
        return send(response, client.getBillingStatus(selection.cursor, options), ({ batch }) => batch);
      case "outstanding":
        return send(response, client.getOutstanding(options), ({ summary }) => summary);
      case "review":
        return send(response, client.getPracticeReview(options), ({ review }) => ({ review }));
    }
  };
}

export default createAppointmentsHandler();
