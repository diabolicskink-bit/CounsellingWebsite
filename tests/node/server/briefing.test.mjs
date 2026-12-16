import assert from "node:assert/strict";
import { test } from "node:test";
import { readAppointmentBriefing, sessionTimes } from "../../../src/contracts/appointmentContract.ts";
import { createZandaClient } from "../../../src/server/zanda/client.ts";
import { appointmentTiming, clientSessionTime } from "../../../src/pages/analytics/briefingTime.ts";

const booking = {
  id: 19, date: "2027-01-10", startAt: "10:00", endAt: "10:50", isActive: true, attendanceState: "Confirmed",
  clients: [{ id: 42 }, { id: 43 }], invoices: [{ id: 15 }], notes: "Phone if late",
};
const previous = { ...booking, id: 14, date: "2026-12-20", attendanceState: "Completed", notes: "omit this" };
const note = {
  id: 70, client: { id: 42 }, appointment: { id: 14 }, type: "Clinical", status: "Completed", name: "Progress",
  sections: [{ label: "Review", fields: [
    { label: "Focus", type: "text", value: "Example\nsecond line" },
    { label: "Topics", type: "multiSelect", value: ["A", "B"] },
    { label: "Discussed", type: "checkbox", value: false },
    { type: "fileUpload", value: ["omit this file"] },
  ] }],
  attachments: ["omit this attachment"],
};
const invoice = {
  providedTo: { id: 42 }, isActive: true, totalCharges: "150.15", totalPayments: 50, invoiceDueDate: "2027-01-04",
};

function contextClient(context, overrides = {}) {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-05T06:30:00Z") });
  const calls = [];
  const responses = {
    "appointments/19": booking,
    past: [{ ...previous, id: 15, date: "2026-12-28", attendanceState: "No Show" }, previous],
    future: [
      { ...booking, id: 20, date: "2027-01-17", attendanceState: "Rescheduled" },
      { ...booking, id: 21, date: "2027-01-24" },
    ],
    notes: [{ ...note, id: 71, client: { id: 43 } }, { ...note, id: 72, status: "Draft" }, note],
    "notes/70": note,
    forms: [{ name: "Intake", client: { id: 42 }, status: "Draft", activityDate: "2027-01-02", scores: ["omit this"] }],
    invoices: [{ ...invoice, id: 15 }, { ...invoice, id: 16 }, { ...invoice, id: 17, invoiceDueDate: "2027-01-05" }],
    ...overrides,
  };
  const client = createZandaClient({ apiKey: "synthetic", fetch: async url => {
    const { pathname, searchParams } = new URL(url);
    const path = pathname.replace("/api/v1/", "");
    const query = Object.fromEntries(searchParams);
    calls.push({ path, query });
    const data = path === "appointments" ? responses[query.dateTo ? "past" : "future"] : responses[path];
    if (!data) return new Response("omit this", { status: 503 });
    const body = Array.isArray(data)
      ? { pageSize: query.pageSize, hasNextPage: false, items: data.map(data => ({ data })) }
      : { data };
    return Response.json(body, { headers: { "Content-Type": "application/vnd.zandaapi+json" } });
  } });
  return { calls, client };
}

test("briefing selects the last completed session, its matching clinical note and other overdue invoices", async context => {
  const { client, calls } = contextClient(context);
  const result = await client.getBriefing(19, 42);
  const data = readAppointmentBriefing(result, 19, 42);
  assert.ok(data);
  assert.equal(readAppointmentBriefing(result, 19, 43), undefined);
  assert.equal(readAppointmentBriefing(result, 10, 42), undefined);
  assert.equal(data.bookingNote, booking.notes);
  assert.equal(data.history.recent[0].attendanceState, "No Show");
  assert.equal(data.history.previous.date, previous.date);
  const selected = data.history.previous.note;
  assert.equal(selected.status, "Completed");
  assert.deepEqual(selected.sections[0].fields.map(field => field.text), ["Example\nsecond line", "A, B", "No"]);
  assert.deepEqual(data.upcoming.map(visit => visit.date), ["2027-01-24"]);
  assert.equal(data.forms[0].status, "Draft");
  assert.deepEqual(data.otherOverdue, { count: 1, balance: 10015 });
  assert.doesNotMatch(JSON.stringify(result), /omit this/);
  assert.deepEqual(calls.filter(call => call.path.startsWith("notes/")).map(call => call.path), ["notes/70"]);
  for (const { path, query } of calls) {
    if (!path.includes("/")) assert.equal(query.clientId, "42");
    if (path === "notes") {
      assert.equal(query.appointmentId, "14");
      assert.equal(query.type, "Clinical");
    }
  }
});

test("briefing rechecks membership even when the cached booking includes the client", async context => {
  const current = { ...booking, clients: [{ id: 42 }], invoices: [] };
  const { client, calls } = contextClient(context, {
    "appointments/19": current, "client-profiles/42": { id: 42, firstName: "Alex" },
  });
  assert.equal((await client.getAppointment(19)).appointment.clients[0].id, 42);
  current.clients = [];
  calls.length = 0;
  assert.deepEqual(await client.getBriefing(19, 42), { type: "failed", reason: "rejected" });
  assert.deepEqual(calls.map(call => call.path), ["appointments/19"]);
});

test("a mismatched note detail and missing form data never leak or masquerade as empty results", async context => {
  const { client } = contextClient(context, { "notes/70": { ...note, client: { id: 43 } }, forms: null });
  const { briefing } = await client.getBriefing(19, 42);
  assert.equal(briefing.history.previous.note, "unavailable");
  assert.equal(briefing.forms, null);
  assert.equal(briefing.upcoming.length, 1);
  assert.doesNotMatch(JSON.stringify(briefing), /Example/);
});

test("history keeps withdrawn bookings but skips one without a time instead of failing", async context => {
  const cancelled = { ...previous, id: 16, date: "2026-12-30", attendanceState: "Cancelled" };
  const { client } = contextClient(context, {
    past: [{ id: 17, isActive: true, attendanceState: "Late Cancellation", clients: [{ id: 42 }] }, cancelled, previous],
  });
  const { briefing } = await client.getBriefing(19, 42);
  assert.deepEqual(briefing.history.recent.map(visit => [visit.date, visit.attendanceState]), [
    ["2026-12-30", "Cancelled"], ["2026-12-20", "Completed"],
  ]);
  assert.equal(briefing.history.previous.date, previous.date);
});

test("no completed session leaves the note empty without requesting the client's unrelated notes", async context => {
  const { client, calls } = contextClient(context, { past: [], forms: [], future: [], invoices: [] });
  const { briefing } = await client.getBriefing(19, 42);
  assert.equal(briefing.history.previous, null);
  assert.deepEqual(briefing.upcoming, []);
  assert.deepEqual(briefing.forms, []);
  assert.equal(calls.some(call => call.path.startsWith("notes")), false);
});

test("session time uses the client's seasonal offset and handles midnight in Perth", () => {
  assert.match(clientSessionTime(booking, "Australia/Sydney"), /13:00–13:50/);
  assert.match(clientSessionTime({ ...booking, date: "2027-07-10" }, "Australia/Sydney"), /12:00–12:50/);
  const overnight = { ...booking, startAt: "23:40", endAt: "00:30" };
  const { start, minutes } = sessionTimes(overnight);
  assert.equal(minutes, 50);
  assert.equal(appointmentTiming(overnight, start - 60000), "Starts in 1 min");
  assert.equal(appointmentTiming(overnight, start + 60000), "49 min remaining");
  assert.match(clientSessionTime(overnight, "Australia/Sydney"), /11 Jan.*02:40–03:30/);
});
