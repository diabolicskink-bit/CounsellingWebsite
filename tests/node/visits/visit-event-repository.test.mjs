import assert from "node:assert/strict";
import { test } from "node:test";
import {
  recordVisitEvent,
  VisitEventIdentityConflictError,
  VisitEventPageViewConflictError,
  VisitEventVisitConflictError,
} from "../../../src/server/visits/events/repository.ts";
import { event } from "./fixtures.mjs";

const observation = { ...event, source: "client" };
const matched = { eventInserted: false, eventMatched: true, pageViewMatched: true, visitMatched: true };
const eventConflict = { ...matched, eventMatched: false };
const pageConflict = { ...eventConflict, pageViewMatched: false };

test("writes the event identity, source and controlled properties", async () => {
  const database = {
    async query(_sql, parameters) {
      assert.deepEqual(parameters, [
        event.eventId, event.visitId, event.pageViewId, event.eventType, "client", JSON.stringify(event.properties),
      ]);
      return [{ ...matched, eventInserted: true }];
    },
  };
  assert.deepEqual(await recordVisitEvent(observation, database), { eventInserted: true });
});

test("a matching event remains idempotent even if a concurrent insert initially hides it", async () => {
  for (const rows of [[matched], [eventConflict, matched]]) {
    const database = { query: async () => [rows.shift()] };
    assert.deepEqual(await recordVisitEvent(observation, database), { eventInserted: false });
  }
});

test("rejects unknown visits, unrelated page views and conflicting event IDs", async () => {
  for (const [row, error] of [
    [{ ...pageConflict, visitMatched: false }, VisitEventVisitConflictError],
    [pageConflict, VisitEventPageViewConflictError],
    [eventConflict, VisitEventIdentityConflictError],
  ]) {
    const database = { query: async () => [row] };
    await assert.rejects(recordVisitEvent(observation, database), error);
  }
});
