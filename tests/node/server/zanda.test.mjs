import assert from "node:assert/strict";
import { test } from "node:test";
import { readAppointmentDetail, readUpcomingAppointments } from "../../../src/contracts/appointmentContract.ts";
import { createZandaClient } from "../../../src/server/zanda/client.ts";

const apiKey = "synthetic-practice-key";
const mediaType = "application/vnd.zandaapi+json";
const emptyPage = { pageSize: 1, hasNextPage: false, items: [] };
const location = {
  data: { name: "Private location", serviceModality: "Phone", isActive: true, id: 123 },
};

function checkWith(fetch) {
  return createZandaClient({ apiKey, fetch }).checkConnection();
}

function pageResponse(page) {
  return Response.json(page, { headers: { "Content-Type": mediaType + "; charset=utf-8" } });
}

test("upcoming appointments look up each client once and return only their name, type and time zone", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-31T17:30:00Z") });
  const appointment = {
    id: "19", date: "2027-01-01", startAt: "01:30:00", endAt: "02:20:00", isActive: true,
    attendanceState: "Confirmed", flag: "Online", notes: "private", clients: [{ id: 42 }],
    location: { name: "Telehealth" }, scheduleReminder: false,
  };
  const queries = [];
  const profiles = [];
  const client = createZandaClient({ apiKey, fetch: async (url) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.startsWith("/api/v1/client-profiles/")) {
      profiles.push(pathname);
      return pageResponse({ data: {
        id: 42, firstName: "Alexandra", preferredName: "Alex", lastName: "Lee", email: "private@example.test",
        customCategory: { id: 4, name: "Individual" }, customStatus: { name: "Active" }, emailAddress: "private@example.test",
        timeZone: "Australia/Sydney",
      } });
    }
    queries.push({ pathname, ...Object.fromEntries(searchParams) });
    if (queries.length === 1) {
      return pageResponse({
        pageSize: 100, hasNextPage: true, nextCursor: "next+page",
        items: [{ data: { ...appointment, id: 20, date: "2027-01-07", flag: null } }],
      });
    }
    return pageResponse({
      pageSize: 100, hasNextPage: false,
      items: [
        { data: appointment },
        { data: { ...appointment, date: "2026-12-31", startAt: "23:59:59" } },
        { data: { ...appointment, date: "2027-01-09" } },
        { data: { ...appointment, isActive: false, clients: [{ id: 8 }] } },
        ...["Cancelled", "Late Cancellation", "Rescheduled"].map(attendanceState => ({
          data: { ...appointment, attendanceState },
        })),
      ],
    });
  } });

  const result = await client.listUpcomingAppointments();
  assert.equal(readUpcomingAppointments(result), result.appointments);
  const query = {
    pathname: "/api/v1/appointments", pageSize: "100", isActive: "true", sort: "dateFrom:asc",
    dateFrom: "2027-01-01T00:00:00", dateTo: "2027-01-08T23:59:59",
  };
  assert.deepEqual(queries, [query, { ...query, cursor: "next+page" }]);
  assert.deepEqual(profiles, ["/api/v1/client-profiles/42"]);
  const clients = [{ name: "Alex Lee", clientType: "Individual", timeZone: "Australia/Sydney" }];
  const contextFields = { location: "Telehealth", group: null };
  assert.deepEqual(result, {
    type: "loaded",
    appointments: [
      { ...contextFields, id: 19, date: "2027-01-01", startAt: "01:30", endAt: "02:20", clients, attendanceState: "Confirmed", flag: "Online" },
      { ...contextFields, id: 20, date: "2027-01-07", startAt: "01:30", endAt: "02:20", clients, attendanceState: "Confirmed", flag: null },
    ],
  });
});

test("group appointments preserve client order and stay visible when a profile cannot be resolved", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-01T00:00:00Z") });
  const requests = [];
  const client = createZandaClient({ apiKey, fetch: async (url) => {
    const { pathname } = new URL(url);
    if (pathname === "/api/v1/appointments") {
      return pageResponse({ ...emptyPage, items: [{ data: {
        date: "2027-01-01", startAt: "09:00", endAt: "10:00", isActive: true, attendanceState: "Group",
        clients: [{ id: "7" }, { id: 8 }, { id: 9 }, { id: "../notes" }],
      } }] });
    }
    requests.push(pathname);
    if (pathname.endsWith("/7")) return new Response(null, { status: 404 });
    return pageResponse({ data: { id: 8, preferredName: " ", firstName: "Sam", lastName: "Taylor", customCategory: null } });
  } });
  const result = await client.listUpcomingAppointments();
  assert.deepEqual(result.appointments[0].clients, [null, { name: "Sam Taylor", clientType: null, timeZone: null }, null, null]);
  assert.deepEqual(requests.sort(), ["/api/v1/client-profiles/7", "/api/v1/client-profiles/8", "/api/v1/client-profiles/9"]);
});

const booking = {
  id: 19, date: "2027-01-01", startAt: "10:00:00", endAt: "10:50:00", isActive: true,
  attendanceState: "Confirmed", flag: "Online", practitioner: { name: "Pat" }, location: { name: "Video" },
  scheduleReminder: false, series: { id: 7 }, notes: "private", clients: [], invoices: [],
};

test("Overview keeps earlier bookings today and seven full Perth days ahead, ordered to the second", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-01T02:00:30Z") });
  const items = [
    { id: 1, startAt: "10:00:45" },
    { id: 2, startAt: "10:00:29" },
    { id: 3, startAt: "10:00:30" },
    { id: 4, date: "2027-01-08", startAt: "23:59:59" },
    { id: 5, date: "2027-01-09", startAt: "00:00:00" },
    { id: 6, startAt: "10:01" },
  ].map(fields => ({ data: { ...booking, ...fields } }));
  const client = createZandaClient({ apiKey, fetch: async () => pageResponse({ pageSize: 100, hasNextPage: false, items }) });
  const { appointments } = await client.listUpcomingAppointments();
  assert.deepEqual(appointments.map(({ id, startAt }) => [id, startAt]), [
    [2, "10:00"], [3, "10:00"], [1, "10:00"], [6, "10:01"], [4, "23:59"],
  ]);
});

test("details read only the selected booking and its linked records, with separate results for each client and invoice", async () => {
  const requests = [];
  const records = {
    "/appointments/19": { ...booking, clients: [{ id: 42 }, { id: 43 }], invoices: [{ id: "9" }, { id: 9 }, { id: 10 }] },
    "/client-profiles/42": {
      id: 42, preferredName: "Alex", lastName: "Lee", timeZone: "Australia/Sydney", customCategory: { name: "Individual" },
      customStatus: { name: "Active" }, dateAdded: "2025-05-01T12:00:00", mobileTelephone: "0400000000",
      emailAddress: "alex@example.test", alertNote: "Check contact preference", dateOfBirth: "1990-05-01",
      pronouns: { id: 2, name: "they/them" },
    },
    "/client-profiles/43": null,
    "/invoices/9": {
      id: 9, appointment: { id: 19 }, invoiceNumber: 31, isActive: true, invoiceDate: "2027-01-01T00:00:00",
      invoiceDueDate: "2027-01-08T00:00:00", totalCharges: "150.10", totalPayments: 50.05, payableBy: "Sponsor",
      invoiceItems: [{ name: "Consultation" }], invoicePayments: [{ id: 7 }],
    },
    "/invoices/10": { id: 10, appointment: { id: 99 }, isActive: true, totalCharges: 50, totalPayments: 50 },
  };
  const client = createZandaClient({ apiKey, fetch: async url => {
    const path = new URL(url).pathname.replace("/api/v1", "");
    requests.push(path);
    return records[path] ? pageResponse({ data: records[path] }) : new Response(null, { status: 404 });
  } });
  const result = await client.getAppointment(19);
  assert.deepEqual(requests.sort(), Object.keys(records).sort());
  assert.equal(readAppointmentDetail(result, 19), result.appointment);
  assert.equal(readAppointmentDetail(result, 20), undefined);
  assert.deepEqual(result.appointment, {
    id: 19, date: booking.date, startAt: "10:00", endAt: "10:50", attendanceState: "Confirmed", flag: "Online",
    practitioner: "Pat", location: "Video", group: null, reminder: false, recurring: true,
    clients: [{
      id: 42, age: 36, pronouns: "they/them", alert: "Check contact preference",
      name: "Alex Lee", clientType: "Individual", timeZone: "Australia/Sydney", status: "Active",
      since: "2025-05-01", phone: "0400000000", email: "alex@example.test",
    }, null],
    invoices: [{
      number: "31", status: "Part paid", charges: 15010, paid: 5005, balance: 10005,
      issued: "2027-01-01", due: "2027-01-08", emailed: null, payer: "Sponsor", items: ["Consultation"],
    }, null],
  });
});

test("a rate limit stops linked batches and delays further Zanda requests, even on refresh", async context => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-01T00:00:00Z") });
  const invoices = Array.from({ length: 8 }, (_, i) => ({ id: i + 1 }));
  let limited = true;
  let invoiceRequests = 0;
  const client = createZandaClient({ apiKey, fetch: async url => {
    if (url.endsWith("/appointments/19")) {
      return pageResponse({ data: { ...booking, clients: [{ id: 42 }], invoices } });
    }
    if (url.endsWith("/client-profiles/42")) {
      return limited ? new Response(null, { status: 429, headers: { "Retry-After": "25" } })
        : pageResponse({ data: { id: 42, firstName: "Alex" } });
    }
    invoiceRequests++;
    await new Promise(resolve => setImmediate(resolve));
    return pageResponse({ data: { isActive: true, totalCharges: 10, totalPayments: 10 } });
  } });
  const partial = await client.getAppointment(19);
  assert.deepEqual(partial.appointment.clients, [null]);
  assert.ok(invoiceRequests > 0 && invoiceRequests < invoices.length);
  assert.equal(partial.appointment.invoices.filter(Boolean).length, invoiceRequests);
  assert.equal(partial.appointment.invoices.at(-1), null);

  limited = false;
  const refresh = await client.getAppointment(19, { refresh: true });
  assert.equal(refresh.reason, "rate_limited");
  context.mock.timers.tick(25_000);
  const retry = await client.getAppointment(19);
  assert.equal(retry.appointment.clients[0].name, "Alex");
  assert.equal(retry.appointment.invoices.filter(Boolean).length, invoices.length);
});

test("invoice balances use cents and distinguish missing, deleted and inaccessible invoices", async () => {
  const rows = [
    { totalCharges: "0.30", totalPayments: "0.30" }, { totalPayments: 0 }, { totalPayments: 110 },
    { totalCharges: 0, totalPayments: 0 }, { isActive: false }, { totalPayments: "" }, { totalPayments: null },
  ];
  const client = createZandaClient({ apiKey, fetch: async url => {
    if (url.endsWith("/appointments/19")) {
      return pageResponse({ data: { ...booking, invoices: rows.map((_, i) => ({ id: i + 1 })) } });
    }
    const id = Number(url.split("/").pop());
    return pageResponse({ data: { id, isActive: true, totalCharges: 100, ...rows[id - 1] } });
  } });
  const { appointment } = await client.getAppointment(19);
  assert.deepEqual(appointment.invoices.map(row => row && [row.status, row.balance]), [
    ["Paid", 0], ["Unpaid", 10000], ["Credit", -1000], ["No charge", 0], ["Deleted", undefined], null, null,
  ]);
  for (const invoices of [[], null, undefined]) {
    const single = createZandaClient({ apiKey, fetch: async () => pageResponse({ data: { ...booking, invoices } }) });
    assert.deepEqual((await single.getAppointment(19)).appointment.invoices, invoices === undefined ? null : []);
  }
});

test("invalid appointment IDs never reach Zanda and unidentified or mismatched bookings never resolve links", async () => {
  let calls = 0;
  const client = createZandaClient({ apiKey, fetch: async url => {
    calls++;
    return pageResponse({ data: { ...booking, id: url.endsWith("/20") ? 19 : undefined, clients: [{ id: 3 }] } });
  } });
  for (const id of [0, -1, 1.5, 2147483648, "19", "../client-profiles/42", null]) {
    assert.deepEqual(await client.getAppointment(id), { type: "failed", reason: "rejected" });
  }
  assert.equal(calls, 0);
  assert.deepEqual(await client.getAppointment(20), { type: "failed", reason: "invalid_response" });
  assert.deepEqual(await client.getAppointment(19), { type: "failed", reason: "invalid_response" });
  assert.equal(calls, 2);
});

test("a failed or incomplete Zanda request never looks like an empty week", async () => {
  const list = (page) => createZandaClient({ apiKey, fetch: async () => pageResponse(page) }).listUpcomingAppointments();
  assert.deepEqual(await list(emptyPage), { type: "loaded", appointments: [] });
  assert.deepEqual(await list({ ...emptyPage, hasNextPage: true }), { type: "failed", reason: "invalid_response" });
  assert.deepEqual(await list({ ...emptyPage, items: [{ data: {} }] }), { type: "failed", reason: "invalid_response" });
});

test("an unreadable client list is shown as unavailable, never as no client", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-01T00:00:00Z") });
  const client = createZandaClient({ apiKey, fetch: async url => pageResponse(new URL(url).pathname.endsWith("/19")
    ? { data: { ...booking, clients: "unreadable" } }
    : { ...emptyPage, items: [{ data: { ...booking, clients: undefined } }] }) });
  assert.deepEqual((await client.listUpcomingAppointments()).appointments[0].clients, [null]);
  assert.deepEqual((await client.getAppointment(19)).appointment.clients, [null]);
});

test("Zanda rejects missing or unsafe keys before requesting anything", async () => {
  let calls = 0;
  for (const key of [undefined, "", "  ", "key\r\nOther: injected", "key\u0000"]) {
    const client = createZandaClient({ apiKey: key, fetch: async () => { calls += 1; } });
    assert.deepEqual(await client.checkConnection(), { type: "failed", reason: "configuration" });
  }
  assert.equal(calls, 0);
});

test("Zanda makes one fixed Australian locations request and discards records and cursors", async () => {
  const requests = [];
  const result = await checkWith(async (url, init) => {
    requests.push({ url, init });
    return pageResponse({
      pageSize: "1",
      hasNextPage: true,
      nextCursor: "private-cursor",
      items: [location],
    });
  });

  assert.deepEqual(result, { type: "connected" });
  assert.equal(requests.length, 1);
  const [{ url, init }] = requests;
  assert.equal(url, "https://zandaapi.zandahealth.com/api/v1/locations?pageSize=1");
  assert.equal(init.method, "GET");
  assert.equal(init.redirect, "manual");
  assert.equal(init.cache, "no-store");
  const headers = new Headers(init.headers);
  assert.equal(headers.get("X-API-Key"), apiKey);
  assert.equal(headers.get("Accept"), mediaType);
  assert.equal(headers.get("X-Time-Zone"), "Australia/Perth");
});

test("Zanda accepts an empty page but rejects incompatible successful responses", async () => {
  assert.deepEqual(await checkWith(async () => pageResponse(emptyPage)), { type: "connected" });

  const invalid = [
    Response.json(emptyPage),
    new Response("{", { headers: { "Content-Type": mediaType } }),
    pageResponse(null),
    pageResponse({ ...emptyPage, pageSize: 10 }),
    pageResponse({ ...emptyPage, hasNextPage: "false" }),
    pageResponse({ ...emptyPage, items: [location, location] }),
    pageResponse({ ...emptyPage, items: [location.data] }),
    pageResponse({ ...emptyPage, items: [{ data: { ...location.data, isActive: "yes" } }] }),
  ];
  for (const response of invalid) {
    assert.deepEqual(await checkWith(async () => response), { type: "failed", reason: "invalid_response" });
  }
});

test("Zanda classifies HTTP failures without reading the body, redirecting or retrying", async () => {
  for (const [status, reason] of [
    [302, "rejected"],
    [400, "rejected"],
    [401, "access"],
    [403, "access"],
    [429, "rate_limited"],
    [503, "unavailable"],
  ]) {
    let calls = 0;
    const response = new Response("private error details", {
      status,
      headers: { Location: "https://example.invalid/redirect" },
    });
    const result = await checkWith(async () => {
      calls += 1;
      return response;
    });
    assert.deepEqual(result, { type: "failed", reason });
    assert.equal(calls, 1);
    assert.equal(response.bodyUsed, false);
  }
});

test("Zanda reports only safe whole seconds from Retry-After", async () => {
  for (const delay of ["0", "25", "-1", "0.5", "1e3", "9007199254740992", "private text"]) {
    const result = await checkWith(async () => new Response(null, {
      status: 429,
      headers: { "Retry-After": delay },
    }));
    const expected = { type: "failed", reason: "rate_limited" };
    if (delay === "0" || delay === "25") expected.retryAfterSeconds = Number(delay);
    assert.deepEqual(result, expected);
  }
});

test("Zanda discards network exceptions containing sensitive details", async () => {
  const result = await checkWith(async () => {
    throw new Error(apiKey + " " + location.data.name);
  });
  assert.deepEqual(result, { type: "failed", reason: "unavailable" });
});

test("Zanda's five-second deadline still applies while waiting for the response body", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  let signal;
  const pending = checkWith(async (_url, init) => {
    signal = init.signal;
    const body = new ReadableStream({
      start(controller) {
        signal.addEventListener("abort", () => controller.error(signal.reason));
      },
    });
    return new Response(body, { headers: { "Content-Type": mediaType } });
  });
  await new Promise((resolve) => setImmediate(resolve));
  context.mock.timers.tick(4_999);
  assert.equal(signal.aborted, false);
  context.mock.timers.tick(1);
  assert.equal(signal.aborted, true);
  assert.deepEqual(await pending, { type: "failed", reason: "timeout" });
});
