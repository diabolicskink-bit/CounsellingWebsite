import type {
  AnalyticsExclusionsApiResponse,
  AnalyticsExclusionUpdateApiResponse,
} from "../../src/shared/reporting/reports.ts";
import { AnalyticsDataUnavailableError } from "../../src/server/reporting/database.ts";
import {
  readExcludedVisitors,
  setVisitorExclusion,
  UnknownAnalyticsVisitorError,
} from "../../src/server/reporting/exclusions.ts";
import { parseExclusionUpdate, type AnalyticsExclusionRequest } from "../../src/server/reporting/request.ts";
import type { AnalyticsResponse } from "../../src/server/http/analytics.ts";

const publicFailureMessage = "Analytics exclusions are unavailable.";

function sendFailure(response: AnalyticsResponse, status: number) {
  return response.status(status).json({ error: publicFailureMessage });
}

export function createAnalyticsExclusionsHandler(
  readExclusions = readExcludedVisitors,
  updateExclusion = setVisitorExclusion,
) {
  return async function handler(
    request: AnalyticsExclusionRequest,
    response: AnalyticsResponse,
  ) {
    response.setHeader("Cache-Control", "private, no-store");

    if (Object.keys(request.query ?? {}).length > 0) {
      return sendFailure(response, 400);
    }

    try {
      if (request.method === "GET") {
        const body: AnalyticsExclusionsApiResponse = { data: await readExclusions() };
        return response.status(200).json(body);
      }

      if (request.method !== "PUT") {
        response.setHeader("Allow", "GET, PUT");
        return sendFailure(response, 405);
      }

      const update = parseExclusionUpdate(request, "visitorId");
      if ("status" in update) return sendFailure(response, update.status);

      const body: AnalyticsExclusionUpdateApiResponse = {
        data: await updateExclusion(update.id, update.excluded),
      };
      return response.status(200).json(body);
    } catch (error) {
      if (error instanceof UnknownAnalyticsVisitorError) {
        return sendFailure(response, 404);
      }

      const errorName = error instanceof Error ? error.name : "UnknownError";
      if (error instanceof AnalyticsDataUnavailableError) {
        console.error("Analytics exclusions unavailable:", errorName);
        return sendFailure(response, 503);
      }

      console.error("Analytics exclusions failed:", errorName);
      return sendFailure(response, 500);
    }
  };
}

export default createAnalyticsExclusionsHandler();
