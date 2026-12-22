import assert from "node:assert/strict";
import { test } from "node:test";
import {
  adjustPaidVisitCostCents,
  formatPaidVisitCostInput,
  parsePaidVisitCostCents,
} from "../../../src/dashboard/analytics/reports/paidVisitCost.ts";

test("typed paid-visit costs preserve exact cents and normalize decimal input", () => {
  for (const [input, cents, formatted] of [
    ["3.10", 310, "3.10"],
    ["1.13", 113, "1.13"],
    ["12", 1200, "12.00"],
    [".5", 50, "0.50"],
    ["0", 0, "0.00"],
  ]) {
    assert.equal(parsePaidVisitCostCents(input), cents, input);
    assert.equal(formatPaidVisitCostInput(cents), formatted, input);
  }
});

test("rejects incomplete, negative and fractional-cent costs", () => {
  for (const input of ["", ".", "-1", "3.101", "3abc"]) {
    assert.equal(parsePaidVisitCostCents(input), null, input);
  }
});

test("one-cent adjustments remain exact and stop at zero", () => {
  assert.equal(adjustPaidVisitCostCents(310, 1), 311);
  assert.equal(adjustPaidVisitCostCents(310, -1), 309);
  assert.equal(adjustPaidVisitCostCents(0, -1), 0);
});
