import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MOTION_REFERENCE_ENABLED } from "../src/utils/motionReference.js";

const create = readFileSync(new URL("../src/pages/Create.jsx", import.meta.url), "utf8");

test("motion reference is switched off", () => {
  assert.equal(MOTION_REFERENCE_ENABLED, false);
});

test("Create shows and sends it only behind the flag", () => {
  assert.match(create, /const showMotionRef = MOTION_REFERENCE_ENABLED && mode === "ai" && videoModel === "kling-2\.6-pro";/);
  assert.match(create, /if \(showMotionRef && motionRefUrl\.trim\(\)\) klingBody\.motion_ref_url/);
  assert.match(create, /\{showMotionRef && \(\s*<div/);
  // No other use of the model check to show or summarise it.
  assert.equal(create.match(/videoModel === "kling-2\.6-pro" &&/g)?.length || 0, 0);
});
