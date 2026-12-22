import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PageEngagementIdentityConflictError,
  recordPageEngagement,
} from "../../../src/server/visits/engagement/repository.ts";
import { engagement } from "./fixtures.mjs";

test("binds the page owner and reports the stored duration after a delayed update", async () => {
  const database = {
    async query(_sql, parameters) {
      assert.deepEqual(parameters, [
        engagement.visitorId, engagement.visitId, engagement.pageViewId, engagement.activeSeconds,
      ]);
      return [{ activeSeconds: 60 }];
    },
  };
  assert.deepEqual(await recordPageEngagement(engagement, database), { activeSeconds: 60 });
});

test("rejects a page view outside the supplied visit and visitor", async () => {
  const database = { query: async () => [] };
  await assert.rejects(recordPageEngagement(engagement, database), PageEngagementIdentityConflictError);
});
