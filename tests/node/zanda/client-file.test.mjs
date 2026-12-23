import assert from "node:assert/strict";
import { test } from "node:test";
import { sessionTimes } from "../../../src/shared/zanda/session.ts";
import { readClientFile, readClientNote } from "../../../src/shared/zanda/client.ts";
import { createZandaClient } from "../../../src/server/zanda/client.ts";
import { formatNoteSections, rawNoteText } from "../../../src/dashboard/practice/client/noteText.ts";
import { appointmentTiming, clientSessionTime, clientTimeZoneLabel } from "../../../src/dashboard/practice/sessionTime.ts";
import { zandaPage, zandaResponse } from "../support/zanda-responses.mjs";

const booking = {
  id: 19, date: "2027-01-10", startAt: "10:00", endAt: "10:50", isActive: true, attendanceState: "Pending",
  clients: [{ id: 42 }, { id: 43 }], invoices: [{ id: 15 }], notes: "Phone if late",
};
const visit = (id, date, attendanceState, extra = {}) => ({
  id, date, startAt: "10:00:00", endAt: "10:50:00", isActive: true, attendanceState, clients: [{ id: 42 }],
  notes: "omit this booking note", ...extra,
});
const sessions = [
  visit(11, "2026-12-06", "Completed"),
  visit(31, "2026-12-13", "Completed"),
  visit(14, "2026-12-20", "Completed"),
  visit(15, "2026-12-28", "Late Cancellation", { cancellationReason: { name: "Illness" } }),
  { id: 16, isActive: true, attendanceState: "Cancelled", clients: [{ id: 42 }] },
  visit(19, "2027-01-10", "Pending"),
  visit(20, "2027-01-17", "Rescheduled"),
  visit(21, "2027-01-24", "Pending"),
  visit(22, "2027-01-31", "Pending", { isActive: false }),
  visit(23, "2027-01-03", "Pending", { clientCapacity: "Personal Appointment", clients: null }),
];
const listed = (id, appointment, extra = {}) => ({
  id, noteNumber: id + 800, client: { id: 42 }, appointment: appointment && { id: appointment },
  type: "Clinical", status: "Completed", name: `Note ${id}`, activityDate: "2026-12-20", createdBy: "Practitioner", ...extra,
});
const notes = [
  listed(74, null, { type: "Admin", name: "Phone call", activityDate: "2026-12-29" }),
  listed(70, 14),
  listed(72, 14, { status: "Draft" }),
  listed(73, 31, { activityDate: "2026-12-13" }),
  listed(76, 11, { type: "Other" }),
];
const note = {
  ...listed(70, 14),
  sections: [{ label: "Review", fields: [
    { label: "Focus", type: "text", value: "Example\nsecond line" },
    { label: "Topics", type: "multiSelect", value: ["A", "B"] },
    { label: "Discussed", type: "checkbox", value: false },
    { label: "Confidentiality Discussed", type: "checkbox", value: true },
    { type: "fileUpload", value: ["omit this file"] },
  ] }, { label: "Confidentiality Discussed?", fields: [{ label: "Date", type: "text", value: "omit this field" }] }],
  attachments: ["omit this attachment"],
};
const profile = {
  id: 42, clientNumber: "1043", salutation: "Ms", firstName: "Alexandra", middleName: "J", lastName: "Lee",
  preferredName: "Alex", dateOfBirth: "1990-03-04T00:00:00", genderIdentity: "Female", occupation: "Teacher",
  streetAddress: "1 Main St", city: "Perth", state: "WA", postalCode: "6000", country: "AU",
  mobileTelephone: "0400 000 000", workTelephone: "08 9000 0000", marketingSource: { id: 3, name: "Google" },
  clientClassifications: [{ id: 1, name: "Self-referred" }], clientInsurers: [],
  customProfileFields: [
    { id: 1, name: "Emergency contact", value: "Sam" },
    { id: 2, name: "Empty", value: null },
    { id: 3, name: "Confidentiallity Discussed", value: "Yes" },
  ],
  isArchived: false, lastModified: "omit this timestamp",
};
const invoice = (id, extra) => ({
  id, invoiceNumber: id + 500, providedTo: { id: 42 }, isActive: true, totalCharges: "150.15", totalPayments: 50,
  invoiceDate: "2027-01-02", invoiceDueDate: "2027-01-04", emailedAt: null, ...extra,
});

const clocked = new WeakSet();

function fakeZanda(context, overrides = {}) {
  if (!clocked.has(context)) context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-05T06:30:00Z") });
  clocked.add(context);
  const calls = [];
  const responses = {
    "appointments/19": booking,
    "appointments/14": { ...booking, id: 14, date: "2026-12-20", attendanceState: "Completed", clients: [{ id: 42 }] },
    "client-profiles/42": profile,
    appointments: sessions,
    notes,
    "notes/70": note,
    "notes/74": { ...note, ...listed(74, null, { type: "Admin", name: "Phone call" }) },
    invoices: [
      // The session is on the 20th in Perth, even when Zanda gives us a UTC timestamp.
      invoice(15, { appointment: { id: 14, appointmentStart: "2026-12-19T23:00:00Z" } }),
      invoice(16, { totalPayments: "150.15" }),
      invoice(17, { invoiceDueDate: "2027-01-20", emailedAt: "2027-01-02T09:00:00+08:00" }),
    ],
    ...overrides,
  };
  const client = createZandaClient({ apiKey: "synthetic", fetch: async url => {
    const { pathname, searchParams } = new URL(url);
    const path = pathname.replace("/api/v1/", "");
    const query = Object.fromEntries(searchParams);
    calls.push({ path, query });
    const data = responses[path];
    if (!data) return new Response("omit this", { status: 503 });
    if (typeof data === "function") return data(query);
    return Array.isArray(data) ? zandaPage(data, undefined, Number(query.pageSize)) : zandaResponse({ data });
  } });
  return { calls, client };
}

test("the client file gathers profile, every booking, every note, unpaid invoices and the last session's note", async context => {
  const { client, calls } = fakeZanda(context);
  const result = await client.getClientFile(19, 42);
  const file = readClientFile(result, 19, 42);
  assert.ok(file);
  assert.equal(readClientFile(result, 19, 43), undefined);
  assert.equal(file.bookingNote, booking.notes);

  assert.deepEqual(file.profile, {
    clientNumber: 1043, fullName: "Ms Alexandra J Lee", preferredName: "Alex", birthDate: "1990-03-04",
    genderIdentity: "Female", identity: null, occupation: "Teacher", address: "1 Main St\nPERTH WA 6000",
    phones: [{ label: "Mobile", number: "0400 000 000" }, { label: "Work", number: "08 9000 0000" }],
    classifications: ["Self-referred"], insurers: [], source: "Google",
    fields: [{ name: "Emergency contact", value: "Sam" }], archived: false,
  });

  assert.deepEqual(file.sessions.map(session => session.id), [11, 31, 14, 15, 19, 20, 21]);
  assert.equal(file.sessions.find(session => session.id === 15).reason, "Illness");
  assert.deepEqual(file.notes.map(({ id, appointmentId }) => [id, appointmentId]), [[74, null], [70, 14], [72, 14], [73, 31]]);
  assert.equal(file.notes[0].type, "Admin");

  // The newest clinical note opens, not the newer admin note.
  assert.equal(file.opening.noteId, 70);
  assert.equal(readClientFile({ file: { ...file, notes: [] } }, 19, 42), undefined);
  assert.deepEqual(file.opening.note.sections[0].fields.map(field => field.text), ["Example\nsecond line", "A, B", "No"]);
  assert.deepEqual(file.unpaid, [
    { number: "515", date: "2026-12-20", due: "2027-01-04", balance: 10015, emailed: null, appointmentId: 14 },
    { number: "517", date: "2027-01-02", due: "2027-01-20", balance: 10015, emailed: "2027-01-02", appointmentId: null },
  ]);
  assert.doesNotMatch(JSON.stringify(result), /omit this/);

  assert.deepEqual(calls.filter(call => call.path.startsWith("notes/")).map(call => call.path), ["notes/70"]);
  assert.equal(calls.some(call => call.path === "forms" || call.path === "referrals"), false);
  for (const { path, query } of calls) {
    if (!path.includes("/")) assert.equal(query.clientId, "42");
  }
  assert.equal(calls.find(call => call.path === "notes").query.appointmentId, undefined);
  assert.equal(calls.find(call => call.path === "invoices").query.isPaid, undefined);
});

test("booking history matches active client invoices across pages and keeps the account limited to money owing", async context => {
  const { client, calls } = fakeZanda(context, {
    appointments: [
      { ...sessions[0], invoices: [{ id: 15 }, { id: 15 }, { id: 16 }] },
      { ...sessions[1], invoices: [{ id: 15 }] },
      sessions[2],
      { ...sessions[3], invoices: [] },
    ],
    invoices: ({ cursor }) => cursor ? zandaPage([
      invoice(16, { totalPayments: 0 }),
      invoice(17, { appointment: { id: 14 } }),
    ]) : zandaPage([
      invoice(15, { appointment: { id: 11 }, totalPayments: "150.15" }),
    ], "next"),
  });
  const file = readClientFile(await client.getClientFile(19, 42), 19, 42);
  assert.deepEqual(calls.filter(call => call.path.startsWith("invoices")).map(call => call.query.cursor), [undefined, "next"]);
  assert.deepEqual(file.sessions.map(session => session.invoices), [
    [
      { number: "515", totals: { charges: 15015, paid: 15015, balance: 0 } },
      { number: "516", totals: { charges: 15015, paid: 0, balance: 15015 } },
    ],
    [null], // The invoice belongs to the first booking.
    [{ number: "517", totals: { charges: 15015, paid: 5000, balance: 10015 } }],
    [],
  ]);
  assert.deepEqual(file.unpaid.map(invoice => [invoice.number, invoice.appointmentId]), [["516", 11], ["517", 14]]);
  file.sessions[0].invoices[0].totals.balance = 1;
  assert.equal(readClientFile({ file }, 19, 42), undefined);
});

test("client addresses preserve unit numbers and postcode zeros and abbreviate Australian territories", async context => {
  const { client } = fakeZanda(context, {
    "client-profiles/42": {
      ...profile, streetAddress: "4/12 Main Street", city: "Darwin", state: "Northern Territory",
      postalCode: "0800", country: "Australia",
    },
  });
  const { file } = await client.getClientFile(19, 42);
  assert.equal(file.profile.address, "4/12 Main Street\nDARWIN NT 0800");
});

test("client files share eligible reads while membership and notes stay live", async context => {
  const { client, calls } = fakeZanda(context, {
    "appointments/19": { ...booking, clients: [{ id: 42 }], invoices: [] },
    appointments: [sessions[0]],
  });
  const count = path => calls.filter(call => call.path === path).length;
  await client.getAppointment(19);
  const files = await Promise.all([client.getClientFile(19, 42), client.getClientFile(19, 42)]);
  assert.ok(files.every(result => result.file.profile.occupation === "Teacher"));
  assert.equal(count("client-profiles/42"), 1);
  assert.equal(count("appointments/19"), 3);
  assert.equal(count("appointments"), 1);
  assert.equal(count("invoices"), 1);
  assert.equal(count("notes"), 2);
  assert.equal(count("notes/70"), 2);

  await client.getClientFile(19, 42, { refresh: true });
  assert.equal(count("client-profiles/42"), 2);
  assert.equal(count("appointments"), 2);
  assert.equal(count("invoices"), 2);
});

test("a malformed profile and another client's records cannot poison subsequent reads", async context => {
  const current = { ...profile, workTelephone: {} };
  const visitRow = { ...sessions[0], clients: [{ id: 43 }] };
  const bill = invoice(15, { providedTo: { id: 43 } });
  const { client } = fakeZanda(context, {
    "client-profiles/42": current, appointments: [visitRow], invoices: [bill], notes: [],
  });
  const { file } = await client.getClientFile(19, 42);
  assert.equal(file.profile, null);
  assert.equal(file.sessions, null);
  assert.equal(file.unpaid, null);

  current.workTelephone = profile.workTelephone;
  visitRow.clients = [{ id: 42 }];
  bill.providedTo = { id: 42 };
  const retry = await client.getClientFile(19, 42);
  assert.equal(retry.file.profile.phones.at(-1).number, profile.workTelephone);
  assert.equal(retry.file.sessions.length, 1);
  assert.equal(retry.file.unpaid[0].balance, 10015);
});

test("every client read rechecks membership even when the cached booking includes the client", async context => {
  const current = { ...booking, clients: [{ id: 42 }], invoices: [] };
  const { client, calls } = fakeZanda(context, { "appointments/19": current });
  assert.equal((await client.getAppointment(19)).appointment.clients[0].id, 42);
  current.clients = [];
  calls.length = 0;
  assert.deepEqual(await client.getClientFile(19, 42), { type: "failed", reason: "rejected" });
  assert.deepEqual(await client.getClientNote(19, 42, 74), { type: "failed", reason: "rejected" });
  assert.deepEqual(calls.map(call => call.path), ["appointments/19", "appointments/19"]);
});

test("unverifiable notes and invoices are unavailable rather than leaked or shown as empty", async context => {
  const { client } = fakeZanda(context, {
    "notes/70": { ...note, client: { id: 43 } },
    invoices: [invoice(15, { providedTo: { id: 43 }, appointment: { id: 14 } })],
  });
  const { file } = await client.getClientFile(19, 42);
  assert.deepEqual(file.opening, { noteId: 70, note: "unavailable" });
  assert.equal(file.unpaid, null);
  assert.equal(file.sessions.length, 7);
  assert.equal(file.sessions.find(session => session.id === 14).invoices, null);
  assert.doesNotMatch(JSON.stringify(file), /Example/);

  const other = fakeZanda(context, { notes: [listed(70, 14, { client: { id: 43 } })], appointments: [visit(19, "2027-01-10", "Pending", { clients: null })] });
  const partial = await other.client.getClientFile(19, 42);
  assert.equal(partial.file.notes, null);
  assert.equal(partial.file.sessions, null);
  assert.equal(partial.file.opening, null);

  const broken = fakeZanda(context, { invoices: [invoice(18, { appointment: { id: "bad" } })] });
  assert.equal((await broken.client.getClientFile(19, 42)).file.unpaid, null);
});

test("a malformed due date flags the deadline without hiding a verified unpaid balance", async context => {
  const { client } = fakeZanda(context, { invoices: [invoice(18, { invoiceDueDate: "bad" })] });
  const file = readClientFile(await client.getClientFile(19, 42), 19, 42);
  assert.equal(file.unpaid[0].balance, 10015);
  assert.equal(file.unpaid[0].invalidDueDate, true);
  assert.equal(file.unpaid[0].due, null);
});

test("a booking prioritises its completed clinical note, even if written later and followed by a draft", async context => {
  const completed = fakeZanda(context, { notes: [
    listed(72, 14, { activityDate: "2026-12-23", status: "Draft" }),
    listed(70, 14, { activityDate: "2026-12-22" }),
    listed(73, 31, { activityDate: "2026-12-13" }),
  ] });
  assert.equal((await completed.client.getClientFile(14, 42)).file.opening.noteId, 70);
});

test("without a linked clinical note only a known activity date through the booking can open automatically", async context => {
  const earlier = fakeZanda(context, { "appointments/19": { ...booking, date: "2026-12-14" }, "notes/73": { ...note, ...listed(73, 31) } });
  assert.equal((await earlier.client.getClientFile(19, 42)).file.opening.noteId, 73);

  const first = fakeZanda(context, {
    appointments: [visit(19, "2027-01-10", "Pending")],
    notes: [listed(70, null, { activityDate: null }), listed(73, null, { activityDate: "2027-01-11" })],
  });
  const { file } = await first.client.getClientFile(19, 42);
  assert.equal(file.opening, null);
  assert.equal(first.calls.some(call => call.path.startsWith("notes/")), false);
});

test("note headings come from standalone lines within each field, including adjacent title and heading lines", () => {
  const lines = [
    "Workshop Overview — Monday 12 April 2027", "Plans / Priorities",
    "First paragraph.", "Second paragraph.", "Timings, Costs and Travel",
    "Notes on the route.", "Next Steps: Follow-Up", "Call back next week", "More details.",
  ];
  const [section] = formatNoteSections([{ label: "Summary", fields: [
    { label: "Details", text: lines.join("\n") },
    { label: "Schedule", text: "Opening\r\nDoors open at noon." },
  ] }]);
  const [details, schedule] = section.fields;
  assert.deepEqual(details.blocks.map(block => block.text), lines);
  assert.deepEqual(details.blocks.filter(block => block.heading).map(block => block.text), [lines[0], lines[1], lines[4], lines[6]]);
  assert.equal(schedule.blocks[0].heading, true);
  assert.equal(schedule.text, "Opening\r\nDoors open at noon.");
});

test("capital letters and punctuation within a line never split note text", () => {
  const text = "PlanDiscussed timing.Next meeting.";
  const [section] = formatNoteSections([{ label: null, fields: [
    { label: null, text }, { label: null, text: "Opening\n" + text },
  ] }]);
  const [single, multiline] = section.fields;
  assert.equal(single.blocks, null);
  assert.equal(single.text, text);
  assert.equal(multiline.blocks[1].text, text);
});

test("raw note values preserve whitespace and literal escapes before display formatting", async context => {
  const value = " \tFirst part.Second part\r\n\n\\n·\u00A0\u200B\u2028\u0000\uFEFF ";
  const { client } = fakeZanda(context, {
    "notes/74": { ...listed(74, null), sections: [{ fields: [
      { value }, { value: "\r \t" }, { value: "omit this", label: " Confidentiallity Discussed " },
      { value: ["omit this file"], type: "fileUpload" },
    ] }] },
  });
  const result = await client.getClientNote(19, 42, 74);
  const note = readClientNote(result, 74);
  assert.doesNotMatch(JSON.stringify(result), /omit this/);
  const [body] = formatNoteSections(note.sections)[0].fields;
  const [source, blank] = formatNoteSections(note.sections, true)[0].fields;
  assert.equal(body.text, value.trim());
  assert.equal(body.blocks, null);
  assert.equal(rawNoteText(source.text), '"·\\tFirst·part.Second·part\\r\\n\\n\\\\n\\u00B7\\u00A0\\u200B\\u2028\\u0000\\uFEFF·"');
  assert.equal(source.blocks, null);
  assert.equal(rawNoteText(blank.text), '"\\r·\\t"');
});

test("a note read on demand must belong to the client", async context => {
  const { client } = fakeZanda(context);
  const result = await client.getClientNote(19, 42, 74);
  assert.equal(readClientNote(result, 74).name, "Phone call");
  assert.equal(readClientNote(result, 70), undefined);

  const mismatched = fakeZanda(context, { "notes/74": { ...note, id: 74, client: { id: 43 } } });
  assert.deepEqual(await mismatched.client.getClientNote(19, 42, 74), { type: "failed", reason: "rejected" });
});

test("the client's time zone and difference from Perth follow the selected session", () => {
  const winter = { ...booking, date: "2027-07-10" };
  assert.equal(clientTimeZoneLabel(booking, "Australia/Sydney"), "AEDT + 3 hours");
  assert.equal(clientTimeZoneLabel(winter, "Australia/Sydney"), "AEST + 2 hours");
  assert.equal(clientTimeZoneLabel(booking, "Australia/Adelaide"), "ACDT + 2.5 hours");
  assert.equal(clientTimeZoneLabel(booking, "Australia/Perth"), "AWST");
  assert.match(clientTimeZoneLabel(booking, "America/New_York"), /− 13 hours$/);
  assert.equal(clientTimeZoneLabel(booking, "Unknown/Zone"), "Unknown/Zone");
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
