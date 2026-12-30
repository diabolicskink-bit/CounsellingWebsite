import {
  getBlockedRequestLogDetails,
  getCrossSiteBlockReason,
  getHeader,
  enquiryOriginPolicy,
} from "../http/request-origin.ts";
import { getBodyByteLength, getJsonPayloadBody, getMediaType } from "../http/request-body.ts";

export type EnquiryRequest = {
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  method?: string;
};

export type ResponseMode = "html" | "json";

type RequestShapeBlock = {
  reason: string;
  status: number;
};

const maxEnquiryBodyBytes = 25 * 1024;
const formMediaType = "application/x-www-form-urlencoded";

function getRequestMediaType(request: EnquiryRequest) {
  return getMediaType(getHeader(request, "content-type"));
}

export function getResponseMode(request: EnquiryRequest): ResponseMode {
  if (getRequestMediaType(request) === formMediaType) return "html";

  const accept = getHeader(request, "accept").toLowerCase();
  return accept.includes("text/html") && !accept.includes("application/json") ? "html" : "json";
}

export function getRequestShapeBlock(
  request: EnquiryRequest,
  environment: Readonly<Record<string, string | undefined>>,
): RequestShapeBlock | null {
  const mediaType = getRequestMediaType(request);

  if (mediaType !== "application/json" && mediaType !== formMediaType) {
    return { reason: "unsupported_content_type", status: 415 };
  }

  const declaredBytes = Number(getHeader(request, "content-length"));
  const body = request.body instanceof URLSearchParams ? request.body.toString() : request.body;

  if (declaredBytes > maxEnquiryBodyBytes || getBodyByteLength(body) > maxEnquiryBodyBytes) {
    return { reason: "body_too_large", status: 413 };
  }

  const reason = getCrossSiteBlockReason(request, environment, enquiryOriginPolicy);
  return reason ? { reason, status: 403 } : null;
}

export function logBlockedEnquiryRequest(
  request: EnquiryRequest,
  block: RequestShapeBlock,
  logWarning: (...data: unknown[]) => void,
) {
  logWarning("Enquiry request blocked:", getBlockedRequestLogDetails(request, block));
}

export function getPayloadBody(request: EnquiryRequest): Record<string, unknown> {
  const { body } = request;
  if (body instanceof URLSearchParams) return Object.fromEntries(body);
  if (typeof body === "string" && getRequestMediaType(request) === formMediaType) {
    return Object.fromEntries(new URLSearchParams(body));
  }

  return getJsonPayloadBody(request);
}
