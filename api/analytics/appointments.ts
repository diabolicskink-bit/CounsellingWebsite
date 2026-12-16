import {
  parseZandaId,
  type AppointmentDetailApiResponse,
  type AppointmentsApiFailure,
  type UpcomingAppointmentsApiResponse,
  type ZandaFailureReason,
} from "../../src/contracts/appointmentContract.ts";
import type { AnalyticsRequest, AnalyticsResponse } from "../../src/server/reporting/request.ts";
import { billingCursorHeader, isBillingCursor } from "../../src/contracts/billingContract.ts";
import { createZandaClient, type ZandaClient } from "../../src/server/zanda/client.ts";

type AppointmentsSelection =
  | { type: "upcoming"; includeRaw: boolean }
  | { type: "billing" }
  | { type: "outstanding" }
  | { type: "briefing"; id: number; clientId: number }
  | { type: "appointment"; id: number };

/** Briefings always need both a booking and a client. Membership is checked against Zanda. */
function getSelection(query: AnalyticsRequest["query"] = {}): AppointmentsSelection | null {
  const entries = Object.entries(query);
  if (entries.length === 0) return { type: "upcoming", includeRaw: false };
  if (entries.length === 2) {
    const id = parseZandaId(query.id);
    const clientId = parseZandaId(query.brief);
    return id && clientId ? { type: "briefing", id, clientId } : null;
  }
  if (entries.length > 1) return null;

  const [[key, value]] = entries;
  if (key === "billing" && value === "1") return { type: "billing" };
  if (key === "outstanding" && value === "1") return { type: "outstanding" };
  if (key === "raw") return value === "1" ? { type: "upcoming", includeRaw: true } : null;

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

/** The key is read when a request runs, so importing this module never needs it. */
function createConfiguredClient() {
  return createZandaClient({ apiKey: process.env.ZANDA_API_KEY, fetch: globalThis.fetch });
}

type AppointmentsRequest = AnalyticsRequest & { headers?: Record<string, string | string[] | undefined> };

export function createAppointmentsHandler(getClient: () => ZandaClient = createConfiguredClient) {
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
    const client = getClient();
    if (selection.type === "outstanding") {
      const result = await client.getOutstanding();
      if (result.type === "failed") return sendZandaFailure(response, result.reason);
      return response.status(200).json(result.summary);
    }
    if (selection.type === "billing") {
      const result = await client.getBillingStatus(cursor);
      if (result.type === "failed") return sendZandaFailure(response, result.reason);
      return response.status(200).json(result.batch);
    }
    if (selection.type === "briefing") {
      const result = await client.getBriefing(selection.id, selection.clientId);
      if (result.type === "failed") return sendZandaFailure(response, result.reason);
      return response.status(200).json({ briefing: result.briefing });
    }
    if (selection.type === "appointment") {
      const result = await client.getAppointment(selection.id);
      if (result.type === "failed") return sendZandaFailure(response, result.reason);
      const body: AppointmentDetailApiResponse = { appointment: result.appointment };
      return response.status(200).json(body);
    }

    const result = await client.listUpcomingAppointments({ includeRaw: selection.includeRaw });
    if (result.type === "failed") return sendZandaFailure(response, result.reason);
    const body: UpcomingAppointmentsApiResponse = { appointments: result.appointments };
    return response.status(200).json(body);
  };
}

export default createAppointmentsHandler();
