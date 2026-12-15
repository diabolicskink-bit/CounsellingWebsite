import type { AnalyticsEnquiryExclusionUpdateApiResponse } from "../../src/contracts/analyticsContract.ts";
import { AnalyticsDataUnavailableError } from "../../src/server/reporting/database.ts";
import {
  setEnquiryExclusion,
  UnknownAnalyticsEnquiryError,
} from "../../src/server/reporting/enquiry-exclusions.ts";
import {
  parseExclusionUpdate,
  type AnalyticsExclusionRequest,
  type AnalyticsResponse,
} from "../../src/server/reporting/request.ts";

function sendFailure(response: AnalyticsResponse, status: number) {
  return response.status(status).json({ error: "Analytics enquiry exclusions are unavailable." });
}

export function createAnalyticsEnquiryExclusionsHandler(updateExclusion = setEnquiryExclusion) {
  return async function handler(request: AnalyticsExclusionRequest, response: AnalyticsResponse) {
    response.setHeader("Cache-Control", "private, no-store");

    if (request.method !== "PUT") {
      response.setHeader("Allow", "PUT");
      return sendFailure(response, 405);
    }
    if (Object.keys(request.query ?? {}).length > 0) return sendFailure(response, 400);

    try {
      const update = parseExclusionUpdate(request, "eventId");
      if ("status" in update) return sendFailure(response, update.status);

      const body: AnalyticsEnquiryExclusionUpdateApiResponse = {
        data: await updateExclusion(update.id.toLowerCase(), update.excluded),
      };
      return response.status(200).json(body);
    } catch (error) {
      if (error instanceof UnknownAnalyticsEnquiryError) return sendFailure(response, 404);

      const errorName = error instanceof Error ? error.name : "UnknownError";
      console.error("Analytics enquiry exclusion failed:", errorName);
      return sendFailure(response, error instanceof AnalyticsDataUnavailableError ? 503 : 500);
    }
  };
}

export default createAnalyticsEnquiryExclusionsHandler();
