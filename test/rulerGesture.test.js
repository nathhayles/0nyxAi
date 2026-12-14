// Run with: npm test
// Ruler: a click jumps the playhead there and a drag scrubs it, nothing else.
// A loop region is only drawn with Shift held, so scrubbing never leaves a
// stray loop band behind.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { rulerDrag, secondsAtX } from "../src/utils/rulerGesture.js";

test("a plain drag scrubs to the pointer and never makes a loop region", () => {
  const out = rulerDrag({ startSec: 2, endSec: 6, movedPx: 120, shiftKey: false });
  assert.equal(out.scrubTo, 6);
  assert.equal(out.loop, null);
});

test("a click (tiny move) just jumps there", () => {
  const out = rulerDrag({ startSec: 2, endSec: 2.02, movedPx: 2, shiftKey: true });
  assert.equal(out.scrubTo, 2.02);
  assert.equal(out.loop, null);
});

test("Shift+drag also scrubs, and sets the loop region, either direction", () => {
  assert.deepEqual(rulerDrag({ startSec: 2, endSec: 6, movedPx: 120, shiftKey: true }), { scrubTo: 6, loop: [2, 6] });
  assert.deepEqual(rulerDrag({ startSec: 6, endSec: 2, movedPx: 120, shiftKey: true }), { scrubTo: 2, loop: [2, 6] });
});

test("seconds from a pointer x: scroll and zoom counted, clamped to the timeline", () => {
  assert.equal(secondsAtX({ clientX: 300, left: 100, scrollLeft: 0, zoom: 100, totalSec: 30 }), 2);
  assert.equal(secondsAtX({ clientX: 300, left: 100, scrollLeft: 500, zoom: 100, totalSec: 30 }), 7);
  assert.equal(secondsAtX({ clientX: 50, left: 100, scrollLeft: 0, zoom: 100, totalSec: 30 }), 0);
  assert.equal(secondsAtX({ clientX: 99999, left: 0, scrollLeft: 0, zoom: 100, totalSec: 30 }), 30);
});

test("the ruler uses it, and the loop button tip says Shift", () => {
  const src = fs.readFileSync(new URL("../src/components/SequencerPanel.jsx", import.meta.url), "utf8");
  assert.match(src, /rulerDrag\(/);
  assert.match(src, /secondsAtX\(/);
  assert.match(src, /Shift\+drag the ruler to set a region/);
});
