import { consultMinutes } from "./fees.ts";

type EnquiryOption = Readonly<{
  label: string;
  value: string;
}>;

export const enquiryFieldLimits = {
  availability: 500,
  email: 320,
  message: 5000,
  mobile: 40,
  name: 160,
  timeZone: 60,
  website: 320,
} as const;

export const enquiryTypes = {
  booking: {
    label: "Booking enquiry",
    value: "booking",
  },
  general: {
    label: "General enquiry",
    value: "general",
  },
} as const satisfies Record<string, EnquiryOption>;

export const bookingTypes = {
  appointment: {
    label: "Make an appointment",
    value: "appointment",
  },
  consult: {
    label: `Request a ${consultMinutes}-minute consult`,
    value: "consult",
  },
} as const satisfies Record<string, EnquiryOption>;

export const contactPaths = {
  appointment: {
    bookingType: bookingTypes.appointment.value,
    enquiryType: enquiryTypes.booking.value,
    value: bookingTypes.appointment.value,
  },
  consult: {
    bookingType: bookingTypes.consult.value,
    enquiryType: enquiryTypes.booking.value,
    value: bookingTypes.consult.value,
  },
  question: {
    enquiryType: enquiryTypes.general.value,
    value: "question",
  },
} as const;

export const contactPathOptions = Object.values(contactPaths);
export type ContactPath = (typeof contactPathOptions)[number]["value"];

export function findContactPath(value: string) {
  return contactPathOptions.find(option => option.value === value);
}
