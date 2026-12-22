import {
  contactPathOptions,
  type ContactPath,
} from "../enquiry/contract.ts";

type ValueOf<T> = T[keyof T];

export const visitEventTypes = {
  contactOptionSelected: "contact_option_selected",
  consultCtaClicked: "consult_cta_clicked",
  emailLinkClicked: "email_link_clicked",
  enquiryStarted: "enquiry_started",
  enquirySubmitAttempted: "enquiry_submit_attempted",
  enquirySent: "enquiry_sent",
  enquiryFailed: "enquiry_failed",
  instagramLinkClicked: "instagram_link_clicked",
  linkedinLinkClicked: "linkedin_link_clicked",
  phoneLinkClicked: "phone_link_clicked",
  sectionVisible: "section_visible",
} as const;

export const visitEventSources = [
  "client",
  "server",
] as const;

export const clientVisitEventTypes = [
  visitEventTypes.contactOptionSelected,
  visitEventTypes.consultCtaClicked,
  visitEventTypes.emailLinkClicked,
  visitEventTypes.enquiryStarted,
  visitEventTypes.instagramLinkClicked,
  visitEventTypes.linkedinLinkClicked,
  visitEventTypes.phoneLinkClicked,
  visitEventTypes.sectionVisible,
] as const;

export const visitSections = [
  "home_intro",
  "home_about",
  "home_inclusive",
  "joel_opening",
  "joel_intro",
  "joel_approach",
  "joel_topics",
  "contact_opening",
  "contact_details",
  "contact_form",
  "contact_options",
  "session_fees",
  "consult_button",
] as const;

export type VisitSection = (typeof visitSections)[number];

export function isVisitSection(value: unknown): value is VisitSection {
  return typeof value === "string" && (visitSections as readonly string[]).includes(value);
}

export const contactOptionValues: readonly ContactPath[] = contactPathOptions.map(
  (option) => option.value,
);

// Mirrors the enquiry_failed reason constraint in database/migrations.
export const enquiryFailureReasons = [
  "configuration",
  "email_provider",
  "network",
  "server",
] as const;

export type VisitEventType = ValueOf<typeof visitEventTypes>;
export type ClientVisitEventType = (typeof clientVisitEventTypes)[number];
export type VisitEventSource = (typeof visitEventSources)[number];
export type VisitEventProperties = Record<string, string>;
export type EnquiryFailureReason = (typeof enquiryFailureReasons)[number];
