// Run with: npm test
// The admin credit-grant "+" button is disabled until the amount and the note
// are valid. It used to be disabled with no explanation. grantBlockReason says
// why, or returns null when the grant can be sent.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { grantBlockReason } from "../src/utils/adminGrant.js";

test("nothing entered: asks for both", () => {
  assert.equal(grantBlockReason("", "", false), "Enter an amount and add a note");
});
test("amount but no note: says add a note", () => {
  assert.equal(grantBlockReason("50", "", false), "Add a note");
  assert.equal(grantBlockReason("50", "   ", false), "Add a note");
});
test("note but no amount", () => {
  assert.equal(grantBlockReason("", "refund", false), "Enter a whole number of credits (1-100000)");
});
test("bad amounts", () => {
  for (const a of ["0", "-5", "2.5", "abc", "100001"]) {
    assert.equal(grantBlockReason(a, "refund", false), "Enter a whole number of credits (1-100000)", a);
  }
});
test("valid grant has no reason; boundaries are allowed", () => {
  assert.equal(grantBlockReason("1", "x", false), null);
  assert.equal(grantBlockReason("100000", "x", false), null);
});
test("while a grant is in flight", () => {
  assert.equal(grantBlockReason("50", "x", true), "Granting...");
});
test("the button is wired to it, and shows the reason", () => {
  const src = fs.readFileSync(new URL("../src/pages/Admin.jsx", import.meta.url), "utf8");
  assert.match(src, /grantBlockReason\(credAmt, credNote, granting\)/);
  assert.match(src, /title=\{grantReason \|\|/);
});
