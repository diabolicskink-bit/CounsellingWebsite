import {
  contactPathOptions,
  enquiryFieldLimits,
  findContactPath,
} from "../../shared/enquiry/contract.ts";
import { getAustralianTimeZoneLabel } from "../../shared/enquiry/timeZones.ts";

export type ValidatedEnquiry = {
  email: string;
  message: string;
  name: string;
} & (
  | { contactPath: "question" }
  | { contactPath: "appointment"; availability: string; timeZoneLabel: string }
  | { contactPath: "consult"; availability: string; timeZoneLabel: string; mobile: string }
);

type ValidationResult =
  | { type: "honeypot" }
  | { type: "invalid" }
  | { type: "valid"; enquiry: ValidatedEnquiry };

function getText(value: unknown) {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" ? first.trim() : "";
}

function getContactPath(payload: Record<string, unknown>) {
  const enquiryType = getText(payload.enquiryType);
  if (!enquiryType) return findContactPath(getText(payload.contactPath))?.value;

  // Earlier versions of the form sent the enquiry and booking types separately.
  const bookingType = getText(payload.bookingType);
  return contactPathOptions.find(path => {
    if (path.enquiryType !== enquiryType) return false;
    return path.enquiryType === "general" || path.bookingType === bookingType;
  })?.value;
}

function isValidReplyAddress(email: string) {
  // Reply-To must contain a single address without header controls or list separators.
  return !/[\u0000-\u001f\u007f<>,;]/.test(email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validateEnquiryPayload(payload: Record<string, unknown>): ValidationResult {
  if (getText(payload.website)) return { type: "honeypot" };

  function field(key: keyof typeof enquiryFieldLimits) {
    const value = getText(payload[key]);
    return value.length <= enquiryFieldLimits[key] ? value : "";
  }

  const contactPath = getContactPath(payload);
  const name = field("name");
  const email = field("email");
  const message = field("message");
  if (!contactPath || !name || !message || !isValidReplyAddress(email)) return { type: "invalid" };

  const contact = { name, email, message };
  if (contactPath === "question") {
    return { type: "valid", enquiry: { ...contact, contactPath } };
  }

  const availability = field("availability");
  const timeZone = field("timeZone");
  if (!availability || !timeZone) return { type: "invalid" };

  const timeZoneLabel = getAustralianTimeZoneLabel(timeZone);
  if (!timeZoneLabel) return { type: "invalid" };

  const booking = { ...contact, availability, timeZoneLabel };
  if (contactPath === "appointment") {
    return { type: "valid", enquiry: { ...booking, contactPath } };
  }

  const mobile = field("mobile");
  if (!mobile) return { type: "invalid" };

  return { type: "valid", enquiry: { ...booking, contactPath, mobile } };
}
