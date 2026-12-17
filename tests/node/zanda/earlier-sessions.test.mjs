import assert from "node:assert/strict";
import { test } from "node:test";
import { createAppointments } from "../../../src/server/zanda/endpoints/appointments.ts";
import { createZandaTransport } from "../../../src/server/zanda/transport.ts";

const before = "2027-01-01";

function session(clientId, fields = {}) {
  return {
    id: 10, clients: [{ id: clientId }], date: "2026-12-31", startAt: "13:00", endAt: "13:30",
    isActive: true, attendanceState: "Completed", ...fields,
  };
}

function page(records, hasNextPage = false) {
  return Response.json({
    pageSize: 100, items: records.map(data => ({ data })), hasNextPage, nextCursor: hasNextPage ? "more" : null,
  }, { headers: { "Content-Type": "application/vnd.zandaapi+json" } });
}

function history(fetch) {
  const transport = createZandaTransport({ apiKey: "synthetic", fetch });
  return createAppointments(transport)({}).earlierSessions;
}

test("only a completed session of at least 30 minutes before the Perth date establishes a return", async () => {
  const queries = [];
  const check = history(async url => {
    const query = Object.fromEntries(new URL(url).searchParams);
    queries.push(query);
    if (query.clientId === "1") return page([session(1)], true);
    return page([
      session(2, { date: before }), session(2, { endAt: "13:29" }), session(2, { isActive: false }),
      session(2, { attendanceState: "No Show" }), session(2, { clientCapacity: "Personal Appointment", clients: null }),
    ]);
  });
  assert.deepEqual(await check([1, 2, 1], before), new Map([[1, true], [2, false]]));
  assert.deepEqual(queries, ["1", "2"].map(clientId => ({
    clientId, isActive: "true", dateTo: "2026-12-31T23:59:59", pageSize: "100", sort: "dateFrom:desc",
  })));
});

test("unverified or incomplete histories never establish a first session", async () => {
  const check = history(async url => {
    switch (new URL(url).searchParams.get("clientId")) {
      case "1": return page([session(99)]);
      case "2": return page([session(2, { id: null })]);
      case "3": return page([session(3, { attendanceState: "Pending" })], true);
      case "4": return page([session(4, { endAt: "invalid" })]);
      case "5": return new Response(null, { status: 503 });
      default: return page([]);
    }
  });
  assert.deepEqual(await check([1, 2, 3, 4, 5, 6], before), new Map([[6, false]]));
});

test("the first 32 distinct clients are checked in order, and a rate limit stops further batches", async () => {
  const ids = Array.from({ length: 35 }, (_, index) => 50 - index);
  const calls = [];
  const check = history(async url => {
    calls.push(Number(new URL(url).searchParams.get("clientId")));
    return page([]);
  });
  assert.equal((await check(ids, "2027-02-29")).size, 0);
  const result = await check([0, ids[0], ...ids], before);
  assert.deepEqual(calls, ids.slice(0, 32));
  assert.deepEqual([...result.keys()], calls);

  let limited = 0;
  const stopped = history(async () => {
    limited++;
    return new Response(null, { status: 429 });
  });
  assert.equal((await stopped(ids, before)).size, 0);
  assert.equal(limited, 4);
});
