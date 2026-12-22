import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { createAppointmentsHandler } from "../../../api/analytics/appointments.ts";
import { createLocalAppointmentsMiddleware } from "../../../scripts/dev/zandaPlugin.ts";
import { createZandaClient } from "../../../src/server/zanda/client.ts";
import {
  readAppointmentDetail,
  readPersonalAppointments,
  readPracticeReview,
  readUpcomingAppointments,
} from "../../../src/shared/zanda/appointments.ts";
import { appointmentsApiUrls } from "../../../src/shared/zanda/api.ts";
import { createResponse } from "../support/http-response.mjs";
import { zandaPage, zandaResponse } from "../support/zanda-responses.mjs";

const summary = {
  id: 19, date: "2027-01-01", startAt: "09:00", endAt: "09:50",
  attendanceState: "Confirmed", flag: null, clients: [], location: null,
};
const appointment = {
  ...summary, practitioner: null, recurring: false, reminder: null, invoices: [],
};

const review = { asOf: Date.parse("2027-01-01T01:00Z"), since: "2026-12-04", sessions: [], notesChecked: true, unverified: [] };

function fakeClient(result = {}) {
  const calls = [];
  return {
    calls,
    client: {
      async listUpcomingAppointments() {
        calls.push(["list"]);
        return result.list ?? { type: "loaded", appointments: [summary] };
      },
      async getAppointment(id) {
        calls.push(["get", id]);
        return result.get ?? { type: "loaded", appointment };
      },
      async getPracticeReview() {
        calls.push(["review"]);
        return { type: "loaded", review };
      },
      async getOutstanding() {
        calls.push(["outstanding"]);
        return { type: "loaded", summary: { balance: 5000, count: 1, overdue: 0, unsent: [], incomplete: false } };
      },
      async getClientFile(appointmentId, clientId) {
        calls.push(["client", appointmentId, clientId]);
        return { type: "loaded", file: { appointmentId, clientId } };
      },
      async getClientNote(appointmentId, clientId, noteId) {
        calls.push(["note", appointmentId, clientId, noteId]);
        return { type: "loaded", note: { id: noteId } };
      },
      async getBillingStatus(cursor) {
        calls.push(["billing", cursor]);
        return { type: "loaded", batch: { invoices: [], scanned: 0, unverified: 0, nextCursor: null } };
      },
    },
  };
}

async function invoke(handler, request) {
  const { response, result } = createResponse();
  await handler(request, response);
  assert.equal(result.headers["cache-control"], "private, no-store");
  return result;
}

test("each accepted query reaches one named Zanda operation", async () => {
  const { calls, client } = fakeClient();
  const handler = createAppointmentsHandler(() => client);

  const list = await invoke(handler, { method: "GET", query: {} });
  const detail = await invoke(handler, { method: "GET", query: { id: "19" } });
  const clientFile = await invoke(handler, { method: "GET", query: { id: "19", client: "42" } });
  const note = await invoke(handler, { method: "GET", query: { id: "19", client: "42", note: "70" } });

  const outstanding = await invoke(handler, { method: "GET", query: { outstanding: "1" } });
  const practiceReview = await invoke(handler, { method: "GET", query: { review: "1" } });
  assert.deepEqual(calls, [
    ["list"], ["get", 19], ["client", 19, 42], ["note", 19, 42, 70], ["outstanding"], ["review"],
  ]);
  assert.deepEqual(readPracticeReview(practiceReview.body), review);
  assert.deepEqual(outstanding.body, { balance: 5000, count: 1, overdue: 0, unsent: [], incomplete: false });
  assert.deepEqual(clientFile.body, { file: { appointmentId: 19, clientId: 42 } });
  assert.deepEqual(note.body, { note: { id: 70 } });
  assert.deepEqual([list.statusCode, detail.statusCode], [200, 200]);
  assert.deepEqual(readUpcomingAppointments(list.body), [summary]);
  assert.deepEqual(readAppointmentDetail(detail.body, 19), appointment);
});

test("the schedule reads only personal times and titles, including blocks crossing Perth midnight", async context => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-31T23:00:00Z") });
  const block = {
    id: 123, title: "Dentist", isActive: true, notes: "private", location: { name: "private" },
    start: "2026-12-31T15:45:00Z", end: "2027-01-01T00:30:00+08:00",
  };
  const queries = [];
  const client = createZandaClient({ apiKey: "synthetic", fetch: async url => {
    const { pathname, searchParams } = new URL(url);
    queries.push({ pathname, ...Object.fromEntries(searchParams) });
    const records = [
      block,
      { ...block, end: "2026-12-31T16:00:00Z" },
      { ...block, isActive: false },
      { ...block, title: null, start: "2027-01-08T20:00", end: "2027-01-08T21:00" },
      { ...block, start: "2027-01-09T09:00", end: "2027-01-09T10:00" },
    ];
    return zandaPage(records);
  } });
  const query = Object.fromEntries(new URL(appointmentsApiUrls.personal, "https://example.test").searchParams);
  const result = await invoke(createAppointmentsHandler(() => client), { method: "GET", query });
  assert.equal(result.statusCode, 200);
  assert.equal(queries.length, 1);
  assert.equal(queries[0].pathname, "/api/v1/personal-appointments");
  assert.equal(queries[0].dateTo, "2027-01-08T23:59:59");
  assert.deepEqual(readPersonalAppointments(result.body), [
    { title: "Dentist", start: Date.parse(block.start), finish: Date.parse(block.end) },
    { title: null, start: Date.parse("2027-01-08T12:00Z"), finish: Date.parse("2027-01-08T13:00Z") },
  ]);
  assert.equal(readPersonalAppointments({ personal: [{ title: "Invalid", start: 12, finish: 4 }] }), undefined);
});

test("a diary week includes overnight carry-over and restricts both calendars to the review and forward windows", async context => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-31T16:00:00Z") });
  const calls = [];
  const client = createZandaClient({ apiKey: "synthetic", fetch: async url => {
    const { pathname, searchParams } = new URL(url);
    calls.push(searchParams.get("dateTo"));
    if (pathname.endsWith("personal-appointments")) return zandaPage([
      { isActive: true, title: "Away", start: "2027-02-04T19:00", end: "2027-02-05T09:00" },
    ]);
    return zandaPage([
      { ...summary, id: 11, date: "2027-02-04", isActive: true },
      { ...summary, id: 12, date: "2027-02-04", startAt: "23:30", endAt: "00:15", isActive: true },
      { ...summary, id: 13, date: "2027-02-11", isActive: true },
      { ...summary, id: 14, date: "2027-02-12", isActive: true },
    ]);
  } });
  const handler = createAppointmentsHandler(() => client);
  const week = "2027-02-05";
  const read = query => invoke(handler, { method: "GET", query });
  const appointments = await read({ week });
  assert.deepEqual(readUpcomingAppointments(appointments.body).map(row => row.id), [12, 13]);
  const blocks = await read({ week, personal: "1" });
  assert.equal(readPersonalAppointments(blocks.body)[0].title, "Away");
  assert.deepEqual(calls, ["2027-02-11T23:59:59", "2027-02-11T23:59:59"]);
  for (const query of [
    { week: "2027-02-06" }, { week: "2026-12-03", personal: "1" }, { week: [week, week] },
    { week: "2027-01-32" }, { week, personal: "0" }, { week, review: "1" },
  ]) assert.equal((await read(query)).statusCode, 400);
  assert.equal(calls.length, 2);
});

test("Overview and booking details share profiles until expiry or manual refresh", async context => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-01T00:00:00Z") });
  const booking = { ...appointment, isActive: true, clients: [{ id: 42 }] };
  let profileReads = 0;
  const client = createZandaClient({ apiKey: "synthetic", fetch: async url => {
    if (url.endsWith("/client-profiles/42")) {
      return zandaResponse({ data: { id: 42, firstName: "Alex", alertNote: `Alert ${++profileReads}` } });
    }
    return url.endsWith("/appointments/19") ? zandaResponse({ data: booking }) : zandaPage([booking]);
  } });
  const handler = createAppointmentsHandler(() => client);
  const overview = await invoke(handler, { method: "GET" });
  assert.equal(overview.body.appointments[0].clients[0].name, "Alex");
  assert.doesNotMatch(JSON.stringify(overview.body), /Alert/);

  async function readAlert(headers) {
    const detail = await invoke(handler, { method: "GET", query: { id: "19" }, headers });
    return detail.body.appointment.clients[0].alert;
  }
  assert.equal(await readAlert(), "Alert 1");
  assert.equal(await readAlert({ "x-zanda-refresh": "1" }), "Alert 2");
  assert.equal(await readAlert(), "Alert 2");
  context.mock.timers.tick(120_000);
  assert.equal(await readAlert(), "Alert 3");
});

test("the dashboard refuses incomplete schedules and unreadable billing totals", () => {
  assert.equal(readUpcomingAppointments({ appointments: [{ ...summary, clients: null }] }), undefined);
  assert.equal(readAppointmentDetail({ appointment: { id: 19 } }, 19), undefined);
  const incomplete = { ...appointment, invoices: [{ status: "Paid" }] };
  assert.equal(readAppointmentDetail({ appointment: incomplete }, 19), undefined);

  const invoice = {
    status: "Paid", number: "1", payer: null, items: [], issued: null, due: null, emailed: null,
    charges: 5000, paid: 5000, balance: 1000,
  };
  const detail = { appointment: { ...appointment, invoices: [invoice] } };
  assert.equal(readAppointmentDetail(detail, 19), undefined);
  invoice.paid = 4000;
  assert.equal(readAppointmentDetail(detail, 19), undefined);
  invoice.status = "Part paid";
  assert.equal(readAppointmentDetail(detail, 19), detail.appointment);
});

test("practice billing accepts only its fixed query and a bounded continuation header", async () => {
  const requests = [];
  const handler = createAppointmentsHandler(() => ({
    async getBillingStatus(cursor) {
      requests.push(cursor);
      return { type: "loaded", batch: { invoices: [], scanned: 1, unverified: 0, nextCursor: null } };
    },
  }));
  const query = { billing: "1" };
  const headers = { "x-billing-cursor": "abc+123=" };
  const first = await invoke(handler, { method: "GET", query });
  assert.equal(first.statusCode, 200);
  assert.equal(first.body.scanned, 1);
  await invoke(handler, { method: "GET", query, headers });
  for (const request of [
    { query: { ...query, id: "3" } }, { query: { ...query, clientId: "3" } },
    { query: { billing: "0" } }, { query: {}, headers },
    { query, headers: { "x-billing-cursor": "x".repeat(4097) } },
    { query: { outstanding: "1" }, headers }, { query: { outstanding: "1", billing: "1" } },
  ]) {
    assert.equal((await invoke(handler, { method: "GET", ...request })).statusCode, 400);
  }
  assert.deepEqual(requests, [undefined, "abc+123="]);
});

test("other methods and queries are refused before Zanda is contacted", async () => {
  let clientsCreated = 0;
  const handler = createAppointmentsHandler(() => {
    clientsCreated += 1;
    return fakeClient().client;
  });

  const post = await invoke(handler, { method: "POST", query: {} });
  assert.equal(post.statusCode, 405);
  assert.equal(post.headers.allow, "GET, PATCH");

  for (const query of [
    { raw: "1" }, { id: "0" }, { id: "019" }, { id: "../client-profiles/42" },
    { id: ["19", "20"] }, { id: "19", extra: "1" }, { visitor: "19" },
    { brief: "42" }, { id: "19", brief: "42" }, { client: "42" }, { id: "19", client: ["42", "43"] },
    { id: "19", client: "42", extra: "1" }, { id: "19", client: "42", note: "0" }, { client: "42", note: "70" },
    { review: "0" }, { review: "1", outstanding: "1" }, { personal: "0" }, { personal: "1", id: "19" },
  ]) {
    assert.equal((await invoke(handler, { method: "GET", query })).statusCode, 400, JSON.stringify(query));
  }
  assert.equal(clientsCreated, 0);
});

test("a Zanda failure returns its category without provider detail", async () => {
  const unconfigured = fakeClient({ list: { type: "failed", reason: "configuration" } });
  const missingKey = await invoke(createAppointmentsHandler(() => unconfigured.client), { method: "GET" });
  assert.equal(missingKey.statusCode, 503);
  assert.deepEqual(missingKey.body, { error: "Appointments are unavailable.", reason: "configuration" });

  const limited = fakeClient({ get: { type: "failed", reason: "rate_limited", retryAfterSeconds: 30 } });
  const rateLimited = await invoke(createAppointmentsHandler(() => limited.client), { method: "GET", query: { id: "19" } });
  assert.equal(rateLimited.statusCode, 502);
  assert.deepEqual(rateLimited.body, { error: "Appointments are unavailable.", reason: "rate_limited" });
});

function localRequest({ url = "/api/analytics/appointments?id=19", headers = {}, remoteAddress = "127.0.0.1" } = {}) {
  return {
    method: "GET",
    url,
    headers: { host: "127.0.0.1:5173", "sec-fetch-site": "same-origin", ...headers },
    socket: { remoteAddress },
  };
}

async function serveLocally(request, handler) {
  const handled = [];
  const middleware = createLocalAppointmentsMiddleware(handler ?? (async (analyticsRequest, analyticsResponse) => {
    handled.push(analyticsRequest);
    analyticsResponse.status(200).json({ ok: true });
  }));
  const response = {
    statusCode: 200,
    body: undefined,
    headers: {},
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    end(body) { this.body = body; },
  };
  let passedOn = false;
  middleware(request, response, () => { passedOn = true; });
  await new Promise((resolve) => setImmediate(resolve));
  return { handled, passedOn, response };
}

test("the dev server answers appointments only for same-origin requests from this machine", async () => {
  const allowed = await serveLocally(localRequest({ url: "/api/analytics/appointments?id=19&id=20" }));
  assert.deepEqual(allowed.handled, [{ method: "GET", query: { id: ["19", "20"] } }]);
  assert.equal(allowed.response.body, JSON.stringify({ ok: true }));

  const headers = { "x-billing-cursor": "abc+123=", "x-zanda-refresh": "1" };
  const billing = await serveLocally(localRequest({ url: "/api/analytics/appointments?billing=1", headers }));
  assert.deepEqual(billing.handled, [{ method: "GET", query: { billing: "1" }, headers }]);

  const unknown = await serveLocally(localRequest({ url: "/api/analytics/appointments?__proto__=1" }));
  assert.deepEqual(Object.keys(unknown.handled[0].query), ["__proto__"]);

  for (const request of [
    localRequest({ remoteAddress: "192.168.1.20" }),
    localRequest({ headers: { host: "attacker.example:5173" } }),
    localRequest({ headers: { "sec-fetch-site": "cross-site" } }),
    localRequest({ headers: { "sec-fetch-site": undefined } }),
    localRequest({ headers: { "x-forwarded-for": "203.0.113.5" } }),
  ]) {
    const refused = await serveLocally(request);
    assert.equal(refused.response.statusCode, 403);
    assert.deepEqual(refused.handled, []);
  }

  const elsewhere = await serveLocally(localRequest({ url: "/api/analytics?date=2027-01-01" }));
  assert.equal(elsewhere.passedOn, true);
  assert.deepEqual(elsewhere.handled, []);
});

test("each dashboard request URL reaches its operation through the local server", async () => {
  const { calls, client } = fakeClient();
  const handler = createAppointmentsHandler(() => client);
  for (const url of [
    appointmentsApiUrls.upcoming, appointmentsApiUrls.review, appointmentsApiUrls.outstanding, appointmentsApiUrls.billing,
    appointmentsApiUrls.appointment({ appointmentId: 19 }), appointmentsApiUrls.client({ appointmentId: 19, clientId: 42 }),
    appointmentsApiUrls.note({ appointmentId: 19, clientId: 42, noteId: 70 }),
  ]) {
    const { response } = await serveLocally(localRequest({ url }), handler);
    assert.equal(response.statusCode, 200, url);
  }
  assert.deepEqual(calls, [
    ["list"], ["review"], ["outstanding"], ["billing", undefined], ["get", 19], ["client", 19, 42], ["note", 19, 42, 70],
  ]);
});

test("the dev adapter forwards bounded status JSON only from the local dashboard", async () => {
  const changes = [];
  const handler = createAppointmentsHandler(() => ({
    async changeFollowUpStatus(change) {
      changes.push(change);
      return { type: "loaded", status: change.status };
    },
  }));
  const body = { appointmentId: 12, status: "On Hold", statusCheck: "1".repeat(64) };
  const patch = async (text, headers = {}) => {
    const input = localRequest({ url: "/api/analytics/appointments", headers: {
      "content-type": "application/json", origin: "http://127.0.0.1:5173", ...headers,
    } });
    const stream = Readable.from([Buffer.from(text.slice(0, 12)), Buffer.from(text.slice(12))]);
    const { response } = await serveLocally(Object.assign(stream, input, { method: "PATCH" }), handler);
    return response.statusCode;
  };
  assert.equal(await patch(JSON.stringify(body)), 200);
  assert.equal(await patch(JSON.stringify(body), { origin: "https://elsewhere.test" }), 403);
  assert.equal(await patch(JSON.stringify(body), { "sec-fetch-site": "cross-site" }), 403);
  assert.equal(await patch("x".repeat(513)), 413);
  assert.equal(await patch("{"), 400);
  assert.deepEqual(changes, [body]);
});
