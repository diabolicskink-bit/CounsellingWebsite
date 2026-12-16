import {
  parseZandaId,
  zandaRefreshHeader,
  type AppointmentDetailApiResponse,
  type AppointmentsApiFailure,
  type UpcomingAppointmentsApiResponse,
  type ZandaFailureReason,
} from "../../src/contracts/appointmentContract.ts";
import type { AnalyticsRequest, AnalyticsResponse } from "../../src/server/reporting/request.ts";
import { billingCursorHeader, isBillingCursor } from "../../src/contracts/billingContract.ts";
import { createZandaClient, type ZandaClient } from "../../src/server/zanda/client.ts";

type AppointmentsSelection =
  | { type: "upcoming" }
  | { type: "billing" }
  | { type: "outstanding" }
  | { type: "briefing"; id: number; clientId: number }
  | { type: "appointment"; id: number };

/** Briefings always need both a booking and a client. Membership is checked against Zanda. */
function getSelection(query: AnalyticsRequest["query"] = {}): AppointmentsSelection | null {
  const entries = Object.entries(query);
  if (entries.length === 0) return { type: "upcoming" };
  if (entries.length === 2) {
    const id = parseZandaId(query.id);
    const clientId = parseZandaId(query.brief);
    return id && clientId ? { type: "briefing", id, clientId } : null;
  }
  if (entries.length > 1) return null;

  const [[key, value]] = entries;
  if (key === "billing" && value === "1") return { type: "billing" };
  if (key === "outstanding" && value === "1") return { type: "outstanding" };

  const id = key === "id" ? parseZandaId(value) : null;
  return id ? { type: "appointment", id } : null;
}

function sendFailure(response: AnalyticsResponse, status: number, body: AppointmentsApiFailure) {
  return response.status(status).json(body);
}

// Only the failure category reaches the owner; provider detail never leaves the Zanda client.
function sendZandaFailure(response: AnalyticsResponse, reason: ZandaFailureReason) {
  return sendFailure(response, reason === "configuration" ? 503 : 502, { error: "Appointments are unavailable.", reason });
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

type AppointmentsRequest = AnalyticsRequest & { headers?: Record<string, string | string[] | undefined> };

export function createAppointmentsHandler(getClient: () => ZandaClient = configuredClientProvider()) {
  return async function handler(request: AppointmentsRequest, response: AnalyticsResponse) {
    response.setHeader("Cache-Control", "private, no-store");
    if (request.method !== "GET") {
      response.setHeader("Allow", "GET");
      return sendFailure(response, 405, { error: "Method not allowed." });
    }

    const selection = getSelection(request.query);
    if (!selection) return sendFailure(response, 400, { error: "Invalid appointment request." });

    const cursor = request.headers?.[billingCursorHeader];
    if (cursor !== undefined && (selection.type !== "billing" || !isBillingCursor(cursor))) {
      return sendFailure(response, 400, { error: "Invalid billing request." });
    }
    const refresh = request.headers?.[zandaRefreshHeader];
    if (refresh !== undefined && refresh !== "1") {
      return sendFailure(response, 400, { error: "Invalid refresh request." });
    }
    const options = { refresh: refresh === "1" };
    const client = getClient();
    if (selection.type === "outstanding") {
      const result = await client.getOutstanding(options);
      if (result.type === "failed") return sendZandaFailure(response, result.reason);
      return response.status(200).json(result.summary);
    }
    if (selection.type === "billing") {
      const result = await client.getBillingStatus(cursor, options);
      if (result.type === "failed") return sendZandaFailure(response, result.reason);
      return response.status(200).json(result.batch);
    }
    if (selection.type === "briefing") {
      const result = await client.getBriefing(selection.id, selection.clientId);
      if (result.type === "failed") return sendZandaFailure(response, result.reason);
      return response.status(200).json({ briefing: result.briefing });
    }
    if (selection.type === "appointment") {
      const result = await client.getAppointment(selection.id, options);
      if (result.type === "failed") return sendZandaFailure(response, result.reason);
      const body: AppointmentDetailApiResponse = { appointment: result.appointment };
      return response.status(200).json(body);
    }

    const result = await client.listUpcomingAppointments(options);
    if (result.type === "failed") return sendZandaFailure(response, result.reason);
    const body: UpcomingAppointmentsApiResponse = { appointments: result.appointments };
    return response.status(200).json(body);
  };
}

export default createAppointmentsHandler();
