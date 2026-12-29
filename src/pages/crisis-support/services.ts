export type PhoneContact = {
  label: "Call" | "Text";
  number: string;
  area?: string;
};

type ServiceDetails = {
  name: string;
  url: string;
  description: string;
};

type Helpline = ServiceDetails & {
  contacts: readonly [PhoneContact, ...PhoneContact[]];
  directoryNote?: never;
};

type Directory = ServiceDetails & {
  directoryNote: string;
  contacts?: never;
};

export type Service = Helpline | Directory;

export type StateService = Service & {
  code: "ACT" | "NSW" | "NT" | "QLD" | "SA" | "TAS" | "VIC" | "WA";
  region: string;
};

export const nationalServices: readonly Helpline[] = [
  {
    name: "Lifeline",
    url: "https://www.lifeline.org.au/get-help/national-services/lifeline-crisis-support",
    description:
      "Crisis support and suicide prevention for anyone in Australia experiencing emotional distress.",
    contacts: [
      { label: "Call", number: "13 11 14" },
      { label: "Text", number: "0477 13 11 14" },
    ],
  },
  {
    name: "Suicide Call Back Service",
    url: "https://www.suicidecallbackservice.org.au/",
    description:
      "Professional counselling for people with suicidal thoughts, people worried about someone at risk, and people affected by suicide.",
    contacts: [{ label: "Call", number: "1300 659 467" }],
  },
  {
    name: "13YARN",
    url: "https://www.13yarn.org.au/",
    description:
      "Culturally safe crisis support with an Aboriginal or Torres Strait Islander Crisis Supporter.",
    contacts: [{ label: "Call", number: "13 92 76" }],
  },
];

const urgentAdvice = "Urgent mental health advice and support.";

export const stateServices: readonly StateService[] = [
  {
    code: "ACT",
    region: "Australian Capital Territory",
    name: "Access Mental Health",
    url: "https://www.canberrahealthservices.act.gov.au/services-and-clinics/services/access-mental-health",
    description: urgentAdvice,
    contacts: [{ label: "Call", number: "1800 629 354" }],
  },
  {
    code: "NSW",
    region: "New South Wales",
    name: "NSW Mental Health Line",
    url: "https://www.health.nsw.gov.au/mentalhealth/Pages/mental-health-line.aspx",
    description: urgentAdvice,
    contacts: [{ label: "Call", number: "1800 011 511" }],
  },
  {
    code: "NT",
    region: "Northern Territory",
    name: "NT Mental Health Line",
    url: "https://nt.gov.au/wellbeing/mental-health/about-mental-health",
    description: urgentAdvice,
    contacts: [{ label: "Call", number: "1800 682 288" }],
  },
  {
    code: "QLD",
    region: "Queensland",
    name: "1300 MH CALL",
    url: "https://www.qld.gov.au/health/mental-health-and-wellbeing/how-to-get-help/1300-mh-call",
    description: urgentAdvice,
    contacts: [{ label: "Call", number: "1300 642 255" }],
  },
  {
    code: "SA",
    region: "South Australia",
    name: "Mental Health Triage Service",
    url: "https://www.sahealth.sa.gov.au/wps/wcm/connect/public+content/sa+health+internet/services/mental+health+and+drug+and+alcohol+services/mental+health+services/find+mental+health+help+now",
    description: urgentAdvice,
    contacts: [{ label: "Call", number: "13 14 65" }],
  },
  {
    code: "TAS",
    region: "Tasmania",
    name: "Access Mental Health",
    url: "https://www.health.tas.gov.au/health-topics/mental-health/tasmanias-mental-health-system/access-mental-health-helpline",
    description: urgentAdvice,
    contacts: [{ label: "Call", number: "1800 332 388" }],
  },
  {
    code: "VIC",
    region: "Victoria",
    name: "Local mental health triage service",
    url: "https://vahi.vic.gov.au/mental-health-services",
    description:
      "Victoria has area-based public mental health triage services rather than one statewide number.",
    directoryNote: "Use the Victorian directory to find the phone number for your local area.",
  },
  {
    code: "WA",
    region: "Western Australia",
    name: "Mental Health Emergency Response Line and RuralLink",
    url: "https://healthywa.health.wa.gov.au/Articles/J_M/Mental-health-emergency",
    description:
      "Mental health emergency assessment, support and referral. MHERL serves Perth metropolitan and Peel callers; RuralLink serves regional and remote WA after hours.",
    contacts: [
      { label: "Call", area: "Metro", number: "1300 555 788" },
      { label: "Call", area: "Peel", number: "1800 676 822" },
      { label: "Call", area: "Regional", number: "1800 552 002" },
    ],
  },
];
