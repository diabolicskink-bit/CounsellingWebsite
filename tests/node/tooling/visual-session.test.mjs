import assert from "node:assert/strict";
import test from "node:test";

import { withVisualSession } from "../../../scripts/dev/visual-session.mjs";

test("rejects routes that can escape or misrepresent the local URL path", async () => {
  const unreachableCallback = () => {
    assert.fail("Invalid routes must be rejected before the callback runs.");
  };

  for (const route of [
    "contact",
    "https://example.com/contact",
    "//example.com/contact",
    "/\\\\example.com/contact",
    "/\t/example.com/contact",
  ]) {
    await assert.rejects(withVisualSession({ route }, unreachableCallback), TypeError);
  }
});
