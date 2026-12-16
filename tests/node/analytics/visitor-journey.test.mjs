import assert from "node:assert/strict";
import { test } from "node:test";
import { buildContactPath } from "../../../src/dashboard/analytics/journey/contactPath.ts";
import {
  buildVisitorJourney,
  enquiryPath,
  formatElapsed,
  journeySpanSeconds,
  returnGapSeconds,
  selectJourneyFocus,
} from "../../../src/dashboard/analytics/journey/visitorJourney.ts";
import { journeyLink, journeyPath } from "../../../src/dashboard/analytics/journey/journeyNavigation.ts";

function page(id, path, viewedAt, activeSeconds) {
  return { activeSeconds, id, path, viewedAt };
}

function event(id, eventType, occurredAt, overrides = {}) {
  return {
    eventType,
    id,
    isEnquiryExcluded: false,
    occurredAt,
    pageViewId: null,
    properties: {},
    source: "client",
    ...overrides,
  };
}

function visit(id, visitNumber, startedAt, lastSeenAt, overrides = {}) {
  return {
    events: [],
    id,
    isBot: false,
    lastSeenAt,
    matchedKeyword: null,
    pageViews: [],
    startedAt,
    totalVisits: 3,
    trafficSource: "direct",
    visitNumber,
    visitorId: "visitor",
    ...overrides,
  };
}

// Reports list visits newest first; the journey reads oldest first.
function createVisits() {
  return [
    visit("third", 3, "2026-09-10T01:00:00Z", "2026-09-10T01:10:00Z", {
      trafficSource: "referral",
      pageViews: [
        page("p4", "/about", "2026-09-10T01:00:00Z", 40),
        page("p5", "/contact", "2026-09-10T01:04:00Z", 10),
        page("p6", "/fees", "2026-09-10T01:08:00Z", 0),
      ],
      events: [
        event("phone", "phone_link_clicked", "2026-09-10T01:05:00Z", { isEnquiryExcluded: true }),
        event("form", "enquiry_sent", "2026-09-10T01:07:00Z", { source: "server" }),
      ],
    }),
    visit("first", 1, "2026-09-01T01:00:00Z", "2026-09-01T01:05:00Z", {
      trafficSource: "paid",
      matchedKeyword: "couples counselling",
      pageViews: [
        page("p1", "/", "2026-09-01T01:00:00Z", 30),
        page("p2", "/about", "2026-09-01T01:02:00Z", 60),
      ],
      events: [event("cta", "consult_cta_clicked", "2026-09-01T01:04:00Z")],
    }),
    visit("second", 2, "2026-09-05T01:00:00Z", "2026-09-05T01:06:00Z", {
      trafficSource: "repeat_paid",
      pageViews: [page("p3", "/contact", "2026-09-05T01:00:00Z", 20)],
      events: [
        event("option", "contact_option_selected", "2026-09-05T01:01:00Z"),
        event("started", "enquiry_started", "2026-09-05T01:02:00Z"),
        event("submitted", "enquiry_submit_attempted", "2026-09-05T01:03:00Z", { source: "server" }),
        event("failed", "enquiry_failed", "2026-09-05T01:03:01Z", { source: "server" }),
        event("instagram", "instagram_link_clicked", "2026-09-05T01:05:00Z"),
      ],
    }),
  ];
}

test("journeys read oldest first and combine outcomes, pages and active time across visits", () => {
  const journey = buildVisitorJourney(createVisits());

  assert.deepEqual(journey.visits.map(({ id }) => id), ["first", "second", "third"]);
  assert.equal(journey.pageViews.length, 6);
  assert.equal(journey.activeSeconds, 160);
  assert.deepEqual(
    journey.pages.map(({ activeSeconds, path, views, visits }) => [path, activeSeconds, views, visits]),
    [["/about", 100, 2, 2], ["/contact", 30, 2, 2], ["/", 30, 1, 1], ["/fees", 0, 1, 1]],
  );
  assert.deepEqual(
    journey.outcomes.map(({ kind, visit: { id } }) => [kind, id]),
    [["failed", "second"], ["phone", "third"], ["form", "third"]],
  );
});

test("the path keeps earlier browsing, stops at the first counted enquiry and labels excluded clicks", () => {
  const [third, first, second] = createVisits();
  for (const entry of third.events) entry.pageViewId = "p5";
  third.events.push(event("later", "section_visible", "2026-09-10T01:09:00Z", {
    pageViewId: "p5", properties: { section: "session_fees" },
  }));
  const contact = buildContactPath(buildVisitorJourney([third, first, second]));
  assert.equal(contact.visitCount, 3);
  assert.equal(contact.pageCount, 5);
  assert.deepEqual(contact.returnedTo, ["/about", "/contact"]);
  assert.equal(contact.enquiry.visitEvent.id, "form");
  assert.equal(contact.enquiry.secondsSinceArrival, 9 * 86_400 + 7 * 60);
  assert.equal(contact.last.page.id, "p5");
  assert.equal(contact.last.actions[0].isEnquiryExcluded, true);
  assert.deepEqual(contact.last.sections, []);
  // The enquiry visit kept going afterwards, so its active time could include later reading.
  assert.deepEqual(
    contact.steps.filter(({ page }) => page).map(({ activeSeconds }) => activeSeconds),
    [30, 60, 20, undefined, undefined],
  );
});

test("a home-only journey distinguishes recorded visibility from missing observations", () => {
  const home = visit("home", 1, "2026-09-01T01:00:00Z", "2026-09-01T01:01:00Z", {
    pageViews: [page("p1", "/", "2026-09-01T01:00:00Z", 42)],
  });
  const previous = buildContactPath(buildVisitorJourney([home]));
  assert.equal(previous.pageCount, 1);
  assert.deepEqual(previous.last.sections, []);
  home.events = ["home_intro", "home_about", "home_intro", "unknown"].map((section, index) =>
    event(String(index), "section_visible", "2026-09-01T01:00:10Z", { pageViewId: "p1", properties: { section } }));
  const current = buildContactPath(buildVisitorJourney([home]));
  assert.deepEqual(current.last.sections, ["home_intro", "home_about"]);
  assert.equal(current.enquiry, undefined);
  assert.equal(current.startedWithoutSend, false);
});

test("repeat views keep their own sections and do not count as return visits", () => {
  const only = visit("one", 1, "2026-09-01T01:00:00Z", "2026-09-01T01:05:00Z", {
    pageViews: [
      page("a", "/working-with-joel", "2026-09-01T01:00:00Z", 30),
      page("b", "/fees", "2026-09-01T01:01:00Z", 35),
      page("c", "/working-with-joel", "2026-09-01T01:03:00Z", 20),
    ],
    events: [
      event("fees", "section_visible", "2026-09-01T01:01:10Z", { pageViewId: "b", properties: { section: "session_fees" } }),
      event("typed", "enquiry_started", "2026-09-01T01:02:00Z", { pageViewId: "b" }),
      event("late", "section_visible", "2026-09-01T01:03:10Z", { pageViewId: "a", properties: { section: "joel_intro" } }),
    ],
  });
  const contact = buildContactPath(buildVisitorJourney([only]));
  assert.deepEqual(contact.steps.map(({ sections }) => sections), [["joel_intro"], ["session_fees"], []]);
  assert.deepEqual(contact.returnedTo, []);
  assert.equal(contact.last.page.id, "c");
  assert.equal(contact.startedWithoutSend, true);
});

test("a direct link click after an earlier form start preserves both observations", () => {
  const early = visit("early", 1, "2026-09-01T01:00:00Z", "2026-09-01T01:05:00Z", {
    pageViews: [page("p", "/contact", "2026-09-01T01:00:00Z", 45)],
    events: [event("start", "enquiry_started", "2026-09-01T01:00:10Z", { pageViewId: "p" })],
  });
  const later = visit("later", 2, "2026-09-02T01:00:00Z", "2026-09-02T01:04:00Z", {
    pageViews: [page("q", "/", "2026-09-02T01:00:00Z", 15)],
    events: [event("email", "email_link_clicked", "2026-09-02T01:00:10Z", { pageViewId: "q" })],
  });
  const contact = buildContactPath(buildVisitorJourney([later, early]));
  assert.equal(contact.enquiry.kind, "email");
  assert.equal(contact.startedWithoutSend, true);
  assert.deepEqual(contact.steps.map(({ actions }) => actions.map(({ id }) => id)), [["start"], ["email"]]);
});

test("overlapping visits preserve the order pages were first read", () => {
  const overlapping = visit("overlap", 2, "2026-09-01T00:59:00Z", "2026-09-01T01:30:00Z", {
    pageViews: [
      page("first-page", "/articles", "2026-09-01T00:59:00Z", 10),
      page("late-page", "/fees", "2026-09-01T01:03:00Z", 5),
      page("repeat", "/about", "2026-09-01T01:05:00Z", 20),
    ],
  });
  const journey = buildVisitorJourney([...createVisits(), overlapping]);

  assert.equal(journey.visits[0].id, "overlap");
  const path = enquiryPath(journey, journey.outcomes[0]);
  assert.deepEqual(path.pagesBefore, ["/articles", "/", "/about", "/fees", "/contact"]);
  assert.equal(path.pageViewsBefore, 6);
});

test("journey links carry only focus IDs and changing visits clears the previous event", () => {
  const journey = buildVisitorJourney(createVisits());
  const enquiry = { visitorId: "visitor", visitId: "third", eventId: "phone", isVisitorExcluded: true };
  const link = journeyLink(enquiry, "excluded enquiries");
  const initial = new URL(link.to, "https://example.test");
  assert.deepEqual(Object.fromEntries(initial.searchParams), { visitor: "visitor", visit: "third", event: "phone" });

  const url = new URL(journeyPath({ visitorId: enquiry.visitorId, visitId: "second" }), initial);
  const focus = selectJourneyFocus(journey, {
    eventId: url.searchParams.get("event"),
    visitId: url.searchParams.get("visit"),
  });
  assert.equal(focus.outcome.visitEvent.id, "failed");
});

test("the path to an enquiry counts only earlier activity and lists paid history newest first", () => {
  const journey = buildVisitorJourney(createVisits());
  const phone = journey.outcomes.find(({ kind }) => kind === "phone");
  const path = enquiryPath(journey, phone);

  assert.equal(path.firstVisit.id, "first");
  assert.deepEqual(path.pagesBefore, ["/", "/about", "/contact"]);
  assert.equal(path.pageViewsBefore, 5);
  assert.deepEqual(path.paidVisits.map(({ id }) => id), ["second", "first"]);
  assert.equal(path.secondsSinceFirstVisit, 9 * 86_400 + 5 * 60);

  const failed = journey.outcomes.find(({ kind }) => kind === "failed");
  assert.deepEqual(enquiryPath(journey, failed).pagesBefore, ["/", "/about", "/contact"]);
  assert.equal(enquiryPath(journey, failed).pageViewsBefore, 3);
});

test("focus prefers the requested visit, then the event's visit, then the latest", () => {
  const journey = buildVisitorJourney(createVisits());
  const focus = (eventId, visitId) => {
    const { outcome, visit: focusedVisit } = selectJourneyFocus(journey, { eventId, visitId });
    return [focusedVisit?.id ?? null, outcome?.visitEvent.id ?? null];
  };

  // Counted enquiries outrank excluded ones and failed sends.
  assert.deepEqual(focus(null, null), ["third", "form"]);
  assert.deepEqual(focus("phone", null), ["third", "phone"]);
  assert.deepEqual(focus("phone", "first"), ["first", "phone"]);
  assert.deepEqual(focus(null, "second"), ["second", "failed"]);
  assert.deepEqual(focus(null, "first"), ["first", "form"]);
  assert.deepEqual(focus("instagram", "unknown"), ["second", "failed"]);

  const quiet = buildVisitorJourney([visit("only", 1, "2026-09-01T01:00:00Z", "2026-09-01T01:01:00Z")]);
  assert.deepEqual(selectJourneyFocus(quiet, { eventId: null, visitId: null }).outcome, null);
});

test("gaps, spans and elapsed labels", () => {
  const [first, second, third] = buildVisitorJourney(createVisits()).visits;

  assert.equal(returnGapSeconds(first, second), 4 * 86_400 - 5 * 60);
  assert.equal(returnGapSeconds(second, first), 0);
  assert.equal(journeySpanSeconds([third, first, second]), 9 * 86_400 + 10 * 60);
  assert.equal(journeySpanSeconds([]), 0);

  for (const [seconds, label] of [
    [59, "under a minute"],
    [60, "1 min"],
    [3599, "60 min"],
    [3600, "1 hour"],
    [7200, "2 hours"],
    [86_399, "24 hours"],
    [86_400, "1 day"],
    [3 * 86_400, "3 days"],
  ]) {
    assert.equal(formatElapsed(seconds), label, String(seconds));
  }
});
