import assert from "node:assert/strict";
import { test } from "node:test";
import { zandaNotesUrl } from "../../../src/dashboard/practice/zandaLinks.ts";
import { clientReturn } from "../../../src/dashboard/practice/navigation.ts";
import { readPracticeReview } from "../../../src/shared/zanda/appointments.ts";
import { createZandaClient } from "../../../src/server/zanda/client.ts";
import { zandaPage, zandaResponse } from "../support/zanda-responses.mjs";

const now = Date.parse("2027-01-15T12:00:00+08:00");

const session = {
  date: "2027-01-14", startAt: "10:00:00", endAt: "10:50:00", isActive: true,
  attendanceState: "Completed", clientCapacity: "Client Appointment", clients: [{ id: 1 }], invoices: [{ id: 900 }],
};

const note = (appointmentId, status = "Completed") => ({
  id: appointmentId + 5000, type: "Clinical", status, client: { id: 1 }, appointment: { id: appointmentId },
});

function reviewClient(context, { appointments, notes, clientNumber = id => String(id + 100) }) {
  context.mock.timers.enable({ apis: ["Date"], now });
  const requests = [];
  const client = createZandaClient({ apiKey: "synthetic", fetch: async url => {
    const { pathname, searchParams } = new URL(url);
    requests.push({ pathname, ...Object.fromEntries(searchParams) });
    if (pathname === "/api/v1/appointments") return zandaPage(appointments);
    if (pathname === "/api/v1/notes") return notes ? zandaPage(notes) : new Response(null, { status: 500 });
    const id = Number(pathname.split("/").pop());
    return zandaResponse({ data: { id, clientNumber: clientNumber(id), firstName: `Client ${id}`, lastName: "Test" } });
  } });
  return { client, requests };
}

test("the review flags ended sessions missing an outcome, a completed note or an invoice", async context => {
  const { client, requests } = reviewClient(context, {
    appointments: [
      { ...session, id: 1 },
      { ...session, id: 2, clients: [{ id: 2 }] },
      { ...session, id: 3, clients: [{ id: 3 }], invoices: null },
      { ...session, id: 4, clients: [{ id: 4 }], attendanceState: "Confirmed", date: "2027-01-15", startAt: "09:00" },
      { ...session, id: 5, clients: [{ id: 5 }], invoices: [], endAt: "10:15:00" },
      { ...session, id: 6, clients: [{ id: 6 }], invoices: undefined },
      { ...session, id: 7, clients: [{ id: 7 }], attendanceState: "Confirmed", date: "2027-01-15", startAt: "11:30" },
      { ...session, id: 8, clients: [{ id: 8 }], attendanceState: "Late Cancellation", invoices: [] },
      { ...session, id: 9, clientCapacity: "Personal Appointment", attendanceState: "Confirmed", clients: null },
    ],
    notes: [
      note(1), { ...note(2, "Draft"), client: { id: 2 }, noteNumber: "37" }, note(3), note(5),
      { ...note(6), appointment: null }, { ...note(7), type: "Admin" },
    ],
  });

  const result = await client.getPracticeReview();
  assert.equal(result.type, "loaded");
  const { review } = result;
  assert.deepEqual(readPracticeReview({ review }), review);

  const listQuery = pathname => requests.find(request => request.pathname === pathname);
  assert.deepEqual(listQuery("/api/v1/appointments"), {
    pathname: "/api/v1/appointments", pageSize: "100", isActive: "true", sort: "dateFrom:asc",
    dateFrom: "2026-12-18T00:00:00", dateTo: "2027-01-15T23:59:59",
  });
  assert.deepEqual(listQuery("/api/v1/notes"), {
    pathname: "/api/v1/notes", pageSize: "100", type: "Clinical",
    dateFrom: "2026-12-18T00:00:00", dateTo: "2027-01-15T23:59:59",
  });
  assert.deepEqual([review.since, review.notesChecked], ["2026-12-18", true]);

  // The current session (7) and short completed bookings (5) are not followed up for notes or invoices.
  assert.deepEqual(review.sessions.map(({ id, issues }) => [id, issues]), [
    [4, ["outcome"]],
    [2, ["draft"]],
    [3, ["invoice"]],
    [6, ["note"]],
  ]);
  assert.deepEqual(review.sessions[0].clients, [{ name: "Client 4 Test", clientType: null, timeZone: null }]);
  // The staff site uses client and note numbers even though the API links use IDs 2 and 5002.
  assert.equal(zandaNotesUrl(review.sessions[1].noteTarget), "https://my.zandahealth.com/Profile/102/Notes#cp37");
  assert.equal(zandaNotesUrl(review.sessions[3].noteTarget), "https://my.zandahealth.com/Profile/106/Notes");
  assert.equal(requests.some(({ pathname }) => pathname.startsWith("/api/v1/notes/")), false);
  // Profiles are read only for clients the result names.
  assert.deepEqual(requests.map(({ pathname }) => pathname).filter(path => path.includes("profiles")).sort(), [
    "/api/v1/client-profiles/2", "/api/v1/client-profiles/3", "/api/v1/client-profiles/4", "/api/v1/client-profiles/6",
  ]);
});

test("a conflicting completed note and unknown invoice links keep the session review visibly incomplete", async context => {
  const { client } = reviewClient(context, {
    appointments: [
      { ...session, id: 1, clients: [{ id: 2 }] },
      { ...session, id: 2, invoices: undefined, startAt: "11:00", endAt: "11:50" },
    ],
    notes: [note(1), note(2)],
  });
  const { review } = await client.getPracticeReview();
  assert.equal(readPracticeReview({ review }), review);
  assert.deepEqual(review.unverified, [
    { date: session.date, startAt: "10:00", reason: "note" },
    { date: session.date, startAt: "11:00", reason: "invoice" },
  ]);
  assert.deepEqual(review.sessions, []);
});

test("a client file returns to known filters and never follows an arbitrary history destination", () => {
  assert.equal(clientReturn({ from: "tasks", issue: "draft" }).to, "/dashboard/tasks?issue=draft");
  assert.equal(clientReturn({ from: "schedule", start: "2027-01-01", day: "2027-01-03" }).to,
    "/dashboard/schedule?start=2027-01-01&day=2027-01-03");
  assert.equal(clientReturn({ from: "clients", filter: "second" }).to, "/dashboard/clients?filter=second");
  assert.equal(clientReturn({ from: "billing", filter: "overdue", sort: "due" }).to, "/dashboard/billing?filter=overdue&sort=due");
  assert.equal(clientReturn({ from: "billing", filter: "name=private", sort: "bad" }).to, "/dashboard/billing");
  assert.equal(clientReturn({ from: "https://example.test" }).to, "/dashboard");
  assert.equal(clientReturn(null).to, "/dashboard");
});

test("ambiguous or missing staff numbers never fall back to API IDs", async context => {
  const { client } = reviewClient(context, {
    appointments: [
      { ...session, id: 1 },
      { ...session, id: 2, clients: [{ id: 2 }] },
      { ...session, id: 3, clients: [{ id: 1 }, { id: 2 }] },
      { ...session, id: 4 },
      { ...session, id: 5, clients: [{ id: 5 }] },
    ],
    clientNumber: id => id === 5 ? undefined : id + 100,
    notes: [
      { ...note(1, "Draft"), noteNumber: 12 }, { ...note(1, "Draft"), id: 6001, noteNumber: 13 },
      { ...note(2, "Draft"), noteNumber: 14 }, note(4, "Draft"),
    ],
  });
  const { review } = await client.getPracticeReview();
  assert.deepEqual(review.sessions.map(row => row.noteTarget), [
    { clientNumber: 101, noteNumber: null }, { clientNumber: 102, noteNumber: null }, null,
    { clientNumber: 101, noteNumber: null }, null,
  ]);
});

test("an unreadable notes list leaves the other checks and says notes were not checked", async context => {
  const { client } = reviewClient(context, {
    appointments: [{ ...session, id: 1, invoices: [] }, { ...session, id: 2, attendanceState: "Pending" }],
    notes: null,
  });
  const { review } = await client.getPracticeReview();
  assert.equal(review.notesChecked, false);
  assert.deepEqual(review.sessions.map(({ id, issues }) => [id, issues]), [[1, ["invoice"]], [2, ["outcome"]]]);
});

test("a failed appointments read fails the review rather than reporting nothing to do", async context => {
  context.mock.timers.enable({ apis: ["Date"], now });
  const client = createZandaClient({ apiKey: "synthetic", fetch: async url =>
    new URL(url).pathname === "/api/v1/notes" ? zandaPage([]) : new Response(null, { status: 503 }) });
  assert.deepEqual(await client.getPracticeReview(), { type: "failed", reason: "unavailable" });
});

test("a booking Zanda lists twice counts once in the review", async context => {
  const open = { ...session, id: 1, attendanceState: "Confirmed" };
  const held = { ...session, id: 2, clients: [{ id: 2 }] };
  const { client } = reviewClient(context, { appointments: [open, held, open, held], notes: [note(2)] });
  const { review } = await client.getPracticeReview();
  assert.deepEqual(review.sessions.map(row => row.id), [1]);
});
