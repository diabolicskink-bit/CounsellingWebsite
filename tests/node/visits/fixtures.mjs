import { format } from "node:util";

const visitorId = "114ba8f9-96f8-41e1-a301-15112400759e";
const visitId = "1a560836-220d-4d33-a05e-5f364891f9cb";
const pageViewId = "a948d3b9-f4d3-4f53-bf5f-0f04150d3aaf";

export const visit = {
  visitorId,
  visitId,
  pageViewId,
  landingPath: "/polyamory-enm-counselling",
  path: "/contact",
  referrerUrl: "https://WWW.Google.com/search?q=sensitive-test-value",
  adCode: "enm",
  gclid: "CjwK-test-click",
  matchType: "p",
  matchedKeyword: "polyamory therapy",
  networkCode: "g",
  isWebDriver: false,
};

export const event = {
  eventId: "f1c7f928-4532-4a77-9734-2d606d064687",
  eventType: "contact_option_selected",
  visitId,
  pageViewId,
  properties: { option: "appointment" },
};

export const engagement = { visitorId, visitId, pageViewId, activeSeconds: 47 };

export function captureLogs(context) {
  const logs = [];
  for (const method of ["error", "warn", "info", "log"]) {
    context.mock.method(console, method, (...args) => logs.push(format(...args)));
  }
  return logs;
}
