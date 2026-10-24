import { isAnalyticsId } from "../../src/contracts/analyticsContract.ts";
import { getJsonPayloadBody, getJsonRequestBodyBlock } from "../../src/server/request-body.ts";
import { AnalyticsDataUnavailableError } from "../../src/server/reporting/database.ts";
import {
  setEnquiryExclusion,
  UnknownAnalyticsEnquiryError,
} from "../../src/server/reporting/enquiry-exclusions.ts";

type EnquiryExclusionRequest = {
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  method?: string;
  query?: Record<string, string | string[] | undefined>;
};

type EnquiryExclusionResponse = {
  json(body: unknown): unknown;
  setHeader(name: string, value: string): void;
  status(statusCode: number): EnquiryExclusionResponse;
};

// Authentication is enforced by the existing /api/analytics middleware boundary.
export function createAnalyticsEnquiryExclusionsHandler(updateExclusion = setEnquiryExclusion) {
  return async function handler(request: EnquiryExclusionRequest, response: EnquiryExclusionResponse) {
    response.setHeader("Cache-Control", "private, no-store");
    const fail = (status: number) => response.status(status).json({
      error: "Analytics enquiry exclusions are unavailable.",
    });

    if (request.method !== "PUT") {
      response.setHeader("Allow", "PUT");
      return fail(405);
    }
    if (Object.keys(request.query ?? {}).length) return fail(400);

    const block = getJsonRequestBodyBlock(request, 1024);
    if (block) return fail(block.status);
    const update = getJsonPayloadBody(request);
    if (
      Object.keys(update).length !== 2
      || !isAnalyticsId(update.eventId)
      || typeof update.excluded !== "boolean"
    ) return fail(400);

    try {
      const data = await updateExclusion(update.eventId.toLowerCase(), update.excluded);
      return response.status(200).json({ data });
    } catch (error) {
      if (error instanceof UnknownAnalyticsEnquiryError) return fail(404);
      console.error("Analytics enquiry exclusion failed:", error instanceof Error ? error.name : "UnknownError");
      return fail(error instanceof AnalyticsDataUnavailableError ? 503 : 500);
    }
  };
}

export default createAnalyticsEnquiryExclusionsHandler();
