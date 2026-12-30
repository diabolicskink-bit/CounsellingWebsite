import { enquiryEmail } from "../../shared/enquiry/contact.ts";
import type { EnquiryFailureReason } from "../../shared/visits/events.ts";
import { buildEnquiryEmail } from "./email.ts";
import type { ValidatedEnquiry } from "./validation.ts";

type EnquiryDeliveryDependencies = {
  environment: Readonly<Record<string, string | undefined>>;
  fetch: typeof globalThis.fetch;
  logError: (...data: unknown[]) => void;
};

type EnquiryDeliveryResult =
  | { type: "sent" }
  | {
      reason: EnquiryFailureReason;
      status: 500 | 502;
      type: "failed";
    };

export async function deliverEnquiry(
  enquiry: ValidatedEnquiry,
  { environment, fetch, logError }: EnquiryDeliveryDependencies,
): Promise<EnquiryDeliveryResult> {
  const to = environment.ENQUIRY_TO_EMAIL || enquiryEmail;
  const from = environment.ENQUIRY_FROM_EMAIL?.trim();
  const apiKey = environment.RESEND_API_KEY?.trim();

  if (!apiKey || !from) {
    const missing = [!apiKey && "RESEND_API_KEY", !from && "ENQUIRY_FROM_EMAIL"].filter(Boolean);
    logError("Enquiry delivery configuration missing", missing.join(", "));
    return { reason: "configuration", status: 500, type: "failed" };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(buildEnquiryEmail(enquiry, { from, to })),
    });

    if (response.ok) return { type: "sent" };

    // Provider responses and exception messages can include enquiry details.
    logError("Resend rejected the enquiry", response.status);
    return { reason: "email_provider", status: 502, type: "failed" };
  } catch {
    logError("Enquiry delivery request failed");
    return { reason: "network", status: 500, type: "failed" };
  }
}
