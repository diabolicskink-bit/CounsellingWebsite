import { handleEnquiry } from "../../../api/enquiry.ts";
import { createResponse } from "../support/http-response.mjs";

export const generalEnquiry = {
  contactPath: "question",
  email: "alex@example.com",
  message: "I would like to ask a question.",
  name: "Alex Person",
  website: "",
};

export const consultEnquiry = {
  ...generalEnquiry,
  contactPath: "consult",
  availability: "Tuesday afternoons",
  mobile: "0412 345 678",
  timeZone: "AWST",
};

export const analyticsContext = {
  analyticsPageViewId: "a948d3b9-f4d3-4f53-bf5f-0f04150d3aaf",
  analyticsVisitId: "1a560836-220d-4d33-a05e-5f364891f9cb",
};

export const jsonHeaders = { "content-type": "application/json" };

export async function submitEnquiry(body, { headers = jsonHeaders, ...overrides } = {}) {
  const { response, result } = createResponse();
  const deliveries = [];
  const errors = [];
  const warnings = [];
  const events = [];
  const background = [];

  await handleEnquiry({ body, headers, method: "POST" }, response, {
    environment: {
      ENQUIRY_FROM_EMAIL: "no-reply@vivecounselling.com.au",
      ENQUIRY_TO_EMAIL: "inbox@example.com",
      RESEND_API_KEY: "test_resend_key",
    },
    fetch: async (url, options) => {
      deliveries.push({ url, ...options, body: JSON.parse(options.body) });
      return Response.json({ id: "accepted" });
    },
    logError: (...args) => errors.push(args),
    logWarning: (...args) => warnings.push(args),
    recordVisitEvent: async event => events.push(event),
    waitUntil: work => background.push(work),
    ...overrides,
  });

  await Promise.all(background);
  return { result, deliveries, errors, warnings, events };
}
