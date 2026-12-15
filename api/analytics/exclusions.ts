import type {
  AnalyticsExclusionsApiResponse,
  AnalyticsExclusionUpdateApiResponse,
} from "../../src/contracts/analyticsContract.ts";
import {
  getJsonPayloadBody,
  getJsonRequestBodyBlock,
  type BodyRequest,
} from "../../src/server/request-body.ts";
import { AnalyticsDataUnavailableError } from "../../src/server/reporting/database.ts";
import {
  readExcludedVisitors,
  setVisitorExclusion,
  UnknownAnalyticsVisitorError,
} from "../../src/server/reporting/exclusions.ts";
import {
  parseExclusionUpdate,
  type AnalyticsRequest,
  type AnalyticsResponse,
} from "../../src/server/reporting/request.ts";

const maximumBodyBytes = 1024;
const publicFailureMessage = "Analytics exclusions are unavailable.";

function sendFailure(response: AnalyticsResponse, status: number) {
  return response.status(status).json({ error: publicFailureMessage });
}

export function createAnalyticsExclusionsHandler(
  readExclusions = readExcludedVisitors,
  updateExclusion = setVisitorExclusion,
) {
  return async function handler(
    request: AnalyticsRequest & BodyRequest,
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

      const block = getJsonRequestBodyBlock(request, maximumBodyBytes);
      if (block) return sendFailure(response, block.status);

      const update = parseExclusionUpdate(getJsonPayloadBody(request));
      if (!update) return sendFailure(response, 400);

      const body: AnalyticsExclusionUpdateApiResponse = {
        data: await updateExclusion(update.visitorId, update.excluded),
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
