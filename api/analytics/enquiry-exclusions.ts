import type {
  AnalyticsEnquiryExclusionsApiResponse,
  AnalyticsEnquiryExclusionUpdateApiResponse,
} from "../../src/shared/reporting/reports.ts";
import { AnalyticsDataUnavailableError } from "../../src/server/reporting/database.ts";
import {
  readExcludedEnquiries,
  setEnquiryExclusion,
  UnknownAnalyticsEnquiryError,
} from "../../src/server/reporting/enquiry-exclusions.ts";
import { parseExclusionUpdate, type AnalyticsExclusionRequest } from "../../src/server/reporting/request.ts";
import type { AnalyticsResponse } from "../../src/server/http/analytics.ts";

function sendFailure(response: AnalyticsResponse, status: number) {
  return response.status(status).json({ error: "Analytics enquiry exclusions are unavailable." });
}

export function createAnalyticsEnquiryExclusionsHandler(
  readExclusions = readExcludedEnquiries,
  updateExclusion = setEnquiryExclusion,
) {
  return async function handler(request: AnalyticsExclusionRequest, response: AnalyticsResponse) {
    response.setHeader("Cache-Control", "private, no-store");

    if (Object.keys(request.query ?? {}).length > 0) return sendFailure(response, 400);

    try {
      if (request.method === "GET") {
        const body: AnalyticsEnquiryExclusionsApiResponse = { data: await readExclusions() };
        return response.status(200).json(body);
      }

      if (request.method !== "PUT") {
        response.setHeader("Allow", "GET, PUT");
        return sendFailure(response, 405);
      }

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
