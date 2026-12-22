import {
  billingCursorHeader, readAppointmentsRequest, zandaRefreshHeader, type AppointmentsApiFailure, type AppointmentsApiResponse,
} from "../../src/shared/zanda/api.ts";
import type { AnalyticsRequest, AnalyticsResponse } from "../../src/server/http/analytics.ts";
import { getJsonPayloadBody, getJsonRequestBodyBlock, type BodyRequest } from "../../src/server/http/request-body.ts";
import { getCrossSiteBlockReason } from "../../src/server/http/request-origin.ts";
import { isStatusChange } from "../../src/shared/zanda/currentContinuity.ts";
import { createZandaClient, type ZandaClient } from "../../src/server/zanda/client.ts";
import type { ZandaFailure } from "../../src/server/zanda/errors.ts";

type AppointmentsRequest = AnalyticsRequest & BodyRequest;
export const statusBodyLimit = 512;

function sendFailure(response: AnalyticsResponse, status: number, body: AppointmentsApiFailure) {
  return response.status(status).json(body);
}

/** A missing key is this server's problem. Every other failure came from Zanda. */
function failureStatus({ reason }: ZandaFailure) {
  return reason === "configuration" ? 503 : 502;
}

/** Same-origin JSON from the dashboard only. The client service rechecks eligibility before writing. */
async function changeStatus(request: AppointmentsRequest, response: AnalyticsResponse, getClient: () => ZandaClient) {
  const { headers } = request;
  if (headers?.["sec-fetch-site"] !== "same-origin" || !headers.origin || !headers.host
    || getCrossSiteBlockReason(request, {}, { allowIpv6Loopback: true })) {
    return sendFailure(response, 403, { error: "Use the dashboard to change a status." });
  }
  const block = getJsonRequestBodyBlock(request, statusBodyLimit);
  if (block) return sendFailure(response, block.status, { error: "Invalid status request." });
  const change = getJsonPayloadBody(request);
  if (Object.keys(request.query ?? {}).length || !isStatusChange(change)) {
    return sendFailure(response, 400, { error: "Invalid status request." });
  }

  const result = await getClient().changeFollowUpStatus(change);
  if (result.type === "stale") return sendFailure(response, 409, { error: "Refresh the follow-up list." });
  if (result.type === "status_unavailable") return sendFailure(response, 422, { error: "Status unavailable." });
  if (result.type === "failed") {
    return sendFailure(response, failureStatus(result), { error: "Status change unconfirmed.", reason: result.reason });
  }
  return response.status(200).json({ status: result.status });
}

/** Only the failure category reaches the owner; provider detail never leaves the Zanda client. */
async function send<Loaded extends { type: "loaded" }>(
  response: AnalyticsResponse,
  pending: Promise<Loaded | ZandaFailure>,
  toBody: (result: Loaded) => AppointmentsApiResponse,
) {
  const result = await pending;
  if (result.type === "failed") {
    return sendFailure(response, failureStatus(result), { error: "Appointments are unavailable.", reason: result.reason });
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
    if (request.method === "PATCH") return changeStatus(request, response, getClient);
    if (request.method !== "GET") {
      response.setHeader("Allow", "GET, PATCH");
      return sendFailure(response, 405, { error: "Method not allowed." });
    }

    const selection = readAppointmentsRequest(request.query, request.headers?.[billingCursorHeader]);
    const refresh = request.headers?.[zandaRefreshHeader];
    if (!selection || (refresh !== undefined && refresh !== "1")) {
      return sendFailure(response, 400, { error: "Invalid appointment request." });
    }

    const options = { refresh: refresh === "1" };
    const client = getClient();
    switch (selection.type) {
      case "upcoming":
        return send(response, client.listUpcomingAppointments(options, selection.week), ({ appointments }) => ({ appointments }));
      case "personal":
        return send(response, client.listPersonalAppointments(options, selection.week), ({ personal }) => ({ personal }));
      case "appointment":
        return send(response, client.getAppointment(selection.appointmentId, options),
          ({ appointment }) => ({ appointment }));
      case "client":
        return send(response, client.getClientFile(selection.appointmentId, selection.clientId, options),
          ({ file }) => ({ file }));
      case "note":
        return send(response, client.getClientNote(selection.appointmentId, selection.clientId, selection.noteId),
          ({ note }) => ({ note }));
      case "billing":
        return send(response, client.getBillingStatus(selection.cursor, options), ({ batch }) => batch);
      case "outstanding":
        return send(response, client.getOutstanding(options), ({ summary }) => summary);
      case "review":
        return send(response, client.getPracticeReview(options), ({ review }) => ({ review }));
      case "practice":
        return send(response, client.getPracticeReport(selection.period, options), ({ report }) => ({ report }));
      case "continuity":
        return send(response, client.getContinuityReport(selection.period, options), ({ report }) => ({ report }));
      case "currentContinuity":
        return send(response, client.getCurrentContinuity(options), ({ report }) => ({ report }));
      case "caseloadSummary":
        return send(response, client.getCaseloadSummary(options), ({ report }) => ({ report }));
      case "continuityHistory":
        return send(response, client.getContinuityHistory(selection.period, options), ({ report }) => ({ report }));
    }
  };
}

export default createAppointmentsHandler();
