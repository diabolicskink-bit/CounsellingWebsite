import assert from "node:assert/strict";
import { test } from "node:test";
import { createAppointmentsHandler } from "../../../api/analytics/appointments.ts";
import { createZandaClient } from "../../../src/server/zanda/client.ts";
import { readPracticeReview } from "../../../src/shared/zanda/appointments.ts";
import { readCurrentContinuity } from "../../../src/shared/zanda/currentContinuity.ts";
import { createResponse } from "../support/http-response.mjs";

const headers = {
  "content-type": "application/json", "sec-fetch-site": "same-origin",
  host: "practice.test", origin: "https://practice.test",
};
const booking = {
  id: 19, date: "2027-01-02", isActive: true, startAt: "09:00", endAt: "09:50",
  attendanceState: "Completed", clients: [{ id: 42, name: "Appointment name" }], invoices: [],
};
const hold = { id: "13", isActive: true, name: "On Hold" };
const closed = { id: 45, isActive: true, name: "Closed" };
const json = body => Response.json(body, { headers: { "Content-Type": "application/vnd.zandaapi+json" } });
const page = (rows, nextCursor) => json({
  items: rows.map(data => ({ data })), pageSize: 100, hasNextPage: !!nextCursor, nextCursor,
});

async function setup(context) {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-05T12:00:00+08:00") });
  const state = {
    appointments: [booking],
    profile: { id: 42, firstName: "Sam", customStatus: { id: 8, name: "Active" }, alertNote: "private" },
    statuses: [hold, closed],
    calls: [],
    writes: [],
  };
  const client = createZandaClient({ apiKey: "synthetic", fetch: async (url, init) => {
    const { pathname, searchParams } = new URL(url);
    state.calls.push({ pathname, searchParams, method: init.method });
    if (init.method === "PATCH") {
      state.writes.push({ url, init });
      if (state.reply) return state.reply();
      const { customStatusId } = JSON.parse(init.body);
      state.profile.customStatus = state.statuses.find(row => Number(row.id) === customStatusId);
      return json({ data: state.profile });
    }
    if (pathname === "/api/v1/appointments") return page(state.appointments);
    if (pathname === "/api/v1/client-profiles/42") return state.profile ? json({ data: state.profile }) : new Response(null, { status: 500 });
    if (pathname === "/api/v1/notes") return page([]);
    if (pathname === "/api/v1/custom-statuses") {
      return searchParams.has("cursor") ? page(state.statuses.slice(1))
        : page(state.statuses.slice(0, 1), state.statuses.length > 1 ? "second" : null);
    }
    return new Response(null, { status: 404 });
  } });
  const handler = createAppointmentsHandler(() => client);
  async function request(input) {
    const { response, result } = createResponse();
    await handler(input, response);
    assert.equal(result.headers["cache-control"], "private, no-store");
    assert.doesNotMatch(JSON.stringify(result.body), /private|synthetic|alertNote|customStatusId/);
    return result;
  }
  const today = async () => readCurrentContinuity((await request({ method: "GET", query: { continuity: "current" } })).body);
  const overview = async () => readPracticeReview((await request({ method: "GET", query: { review: "1" } })).body);
  const [row] = (await today()).review;
  assert.equal(row.name, "Sam");
  const body = { appointmentId: row.appointmentId, statusCheck: row.statusCheck, status: "On Hold" };
  const patch = (changes = {}) => request({ method: "PATCH", headers, body, ...changes });
  return { state, today, overview, patch, body };
}

for (const status of [hold, closed]) {
  test(`${status.name} changes only the linked Zanda status, then leaves both follow-up lists`, async context => {
    const { state, today, overview, patch, body } = await setup(context);
    const before = await overview();
    assert.equal(before.unbooked.length, 1);
    assert.equal(state.writes.length, 0);
    const result = await patch({ body: { ...body, status: status.name } });
    assert.equal(result.statusCode, 200);
    assert.deepEqual(result.body, { status: status.name });
    assert.equal(state.writes.length, 1);
    const [{ url, init }] = state.writes;
    assert.equal(url, "https://zandaapi.zandahealth.com/api/v1/client-profiles/clients/42");
    assert.equal(init.headers["Content-Type"], "application/json");
    assert.equal(init.headers["X-API-Key"], "synthetic");
    assert.equal(init.redirect, "manual");
    assert.equal(init.cache, "no-store");
    assert.deepEqual(JSON.parse(init.body), { customStatusId: Number(status.id) });
    const lists = state.calls.filter(call => call.pathname.endsWith("/custom-statuses"));
    assert.deepEqual(lists.map(call => [call.searchParams.get("isActive"), call.searchParams.get("cursor")]),
      [["true", null], ["true", "second"]]);
    const current = await today();
    assert.deepEqual(current.review, []);
    assert.equal(current.unbooked, 1);
    const after = await overview();
    assert.deepEqual(after.unbooked, []);
    assert.equal(after.uncheckedStatuses, 0);
    assert.deepEqual(after.attendance, before.attendance);
    assert.deepEqual(after.sessions, before.sessions);
    assert.equal((await patch()).statusCode, 409);
    assert.equal(state.writes.length, 1);
  });
}

test("status requests require same-origin JSON and only the review check, booking ID and allowed name", async context => {
  const { patch, state, body } = await setup(context);
  state.calls.length = 0;
  for (const request of [
    { headers: {} }, { headers: { ...headers, origin: "https://other.test" } },
    { headers: { ...headers, "sec-fetch-site": "same-site" } },
    { headers: { ...headers, "content-type": "text/plain" } },
    { headers: { ...headers, "content-length": "10000" } }, { query: { id: "19" } },
    { body: { ...body, clientId: 42 } }, { body: { ...body, customStatusId: 13 } },
    { body: { ...body, status: "Active" } }, { body: { ...body, appointmentId: -1 } },
    { body: { ...body, statusCheck: "" } }, { body: null },
  ]) {
    assert.ok([400, 403, 413, 415].includes((await patch(request)).statusCode));
  }
  assert.equal(state.calls.length, 0);
});

test("fresh eligibility and profile checks stop stale or altered approvals before any write", async context => {
  const { state, patch, body } = await setup(context);
  const profile = state.profile;
  assert.equal((await patch({ body: { ...body, statusCheck: "0".repeat(64) } })).statusCode, 409);
  for (const appointments of [
    [], [{ ...booking, clients: [{ id: 42 }, { id: 12 }] }],
    [{ ...booking, clientCapacity: "Personal Appointment" }], [{ ...booking, isActive: false }],
    [booking, { ...booking, id: 20, date: "2027-01-06", attendanceState: "Confirmed" }],
    [booking, { ...booking, id: 21, date: "2027-01-04" }],
  ]) {
    state.appointments = appointments;
    assert.equal((await patch()).statusCode, 409);
  }
  state.appointments = [booking];
  for (const update of [{ isArchived: true }, { firstName: "Chris" }, { customStatus: closed },
    { customStatus: { id: 18, name: "Discharged" } }]) {
    state.profile = { ...profile, ...update };
    assert.equal((await patch()).statusCode, 409);
  }
  state.profile = profile;
  context.mock.timers.tick(86_400_000);
  assert.equal((await patch()).statusCode, 409);
  assert.equal(state.writes.length, 0);
});

test("inactive, missing and ambiguous status names cannot select a Zanda ID", async context => {
  const { state, patch } = await setup(context);
  for (const statuses of [[], [closed], [{ ...hold, isActive: false }], [hold, { id: 42, name: " on hold ", isActive: true }]]) {
    state.statuses = statuses;
    assert.equal((await patch()).statusCode, 422);
  }
  assert.equal(state.writes.length, 0);
});

test("a failed write or mismatched acknowledgement cannot claim success or trigger a retry", async context => {
  const { state, patch } = await setup(context);
  let count = 0;
  for (const reply of [
    () => new Response("private", { status: 403 }),
    () => json({ data: { id: 42, customStatus: closed } }),
    () => json({ data: { id: 43, customStatus: hold } }),
    () => json({ data: { id: 42, customStatus: { ...hold, name: "Other" } } }),
    () => { throw new Error("private"); },
  ]) {
    state.reply = reply;
    const result = await patch();
    assert.equal(result.statusCode, 502);
    assert.equal(state.writes.length, ++count);
  }
});

test("a failed profile lookup leaves follow-up unverified and keeps Overview session tasks", async context => {
  const { state, overview, patch } = await setup(context);
  state.profile = null;
  context.mock.timers.tick(121_000);
  assert.equal((await patch()).statusCode, 502);
  assert.equal(state.writes.length, 0);
  const review = await overview();
  assert.equal(review.uncheckedStatuses, 1);
  assert.equal(review.unbooked.length, 0);
  assert.equal(review.sessions.length, 1);
});
