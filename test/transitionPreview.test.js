// Run with: npm test
// Pure parts of the in-editor transition preview (src/utils/transitionPreview.js).
// The drawing itself is checked in a real browser: test/e2e/transitionsPreview.e2e.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { radialMask, pixelBlock, WHIP_PAN_MAX_DUR, fitRect } from "../src/utils/transitionPreview.js";
import { TRANSITION_CATALOG } from "../src/utils/transitions.js";

test("radial sweeps clockwise from 12 o'clock, 0 to 360 degrees", () => {
  assert.match(radialMask(0), /#000 0deg, #000 0deg, transparent 0deg/);
  assert.match(radialMask(0.25), /#000 90deg, transparent 90deg/);
  assert.match(radialMask(1), /#000 360deg, transparent 360deg/);
  assert.match(radialMask(0.5), /from 0deg at 50% 50%/);
  assert.match(radialMask(2), /360deg/); // clamped
});

test("pixelize blocks: a sharp picture at both ends, the biggest blocks in the middle", () => {
  assert.equal(pixelBlock(0, 360, 640), 1);
  assert.equal(pixelBlock(1, 360, 640), 1);
  const mid = pixelBlock(0.5, 360, 640);
  assert.ok(mid > 20, `blocks in the middle (${mid})`);
  assert.ok(pixelBlock(0.25, 360, 640) < mid && pixelBlock(0.75, 360, 640) < mid);
  assert.equal(pixelBlock(0.3, 360, 640), pixelBlock(0.7, 360, 640)); // symmetric
});

test("pixelize and radial have their own preview, every other type keeps its own", () => {
  assert.equal(TRANSITION_CATALOG.pixelize.previewAnim, "pixelize");
  assert.equal(TRANSITION_CATALOG.radial.previewAnim, "radial");
  const src = fs.readFileSync(new URL("../src/utils/transitionPreview.js", import.meta.url), "utf8");
  for (const type of Object.keys(TRANSITION_CATALOG)) {
    if (type === "dissolve") continue; // the one type that is a plain fade in the preview as well
    assert.match(src, type === "fade" ? /fade/ : new RegExp(`type === "${type}"|type === "fadeblack" \\|\\| type === "fadewhite"`), `${type} has a branch`);
  }
});

test("the editor uses the module, not its own copy", () => {
  const ed = fs.readFileSync(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
  assert.match(ed, /from "\.\.\/utils\/transitionPreview\.js"/);
  assert.doesNotMatch(ed, /^function applyTransition\(/m);
});

test("whip pan is capped short in the preview exactly as in the export", () => {
  assert.equal(WHIP_PAN_MAX_DUR, 0.25);
  const back = "/srv/onyx/backend/lib/transitionsJoin.js";
  if (fs.existsSync(back)) assert.match(fs.readFileSync(back, "utf8"), /const WHIP_PAN_MAX_DUR = 0\.25/);
});

test("fitRect follows CSS object-fit: contain keeps the bars, cover fills, fill stretches", () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`);
  // a 9:16 picture (180 x 320) on a 16:9 canvas (320 x 180)
  let r = fitRect("contain", 320, 180, 180, 320);
  near(r.h, 180); near(r.w, 101.25); near(r.x, (320 - 101.25) / 2); near(r.y, 0);
  r = fitRect("cover", 320, 180, 180, 320);
  near(r.w, 320); near(r.h, 568.888888889); near(r.x, 0); near(r.y, (180 - 568.888888889) / 2);
  assert.deepEqual(fitRect("fill", 320, 180, 180, 320), { x: 0, y: 0, w: 320, h: 180 });
  assert.deepEqual(fitRect(undefined, 320, 180, 180, 320), { x: 0, y: 0, w: 320, h: 180 });
  r = fitRect("none", 320, 180, 180, 320); near(r.w, 180); near(r.h, 320); near(r.x, 70); near(r.y, -70);
  r = fitRect("scale-down", 320, 180, 40, 40); near(r.w, 40); near(r.h, 40); // never enlarged
  r = fitRect("scale-down", 320, 180, 180, 320); near(r.h, 180);
  // the same shape: no bars
  r = fitRect("contain", 180, 320, 180, 320); near(r.x, 0); near(r.y, 0); near(r.w, 180); near(r.h, 320);
  // not loaded yet: fills the box rather than dividing by zero
  assert.deepEqual(fitRect("contain", 320, 180, 0, 0), { x: 0, y: 0, w: 320, h: 180 });
});

test("the module raises the incoming slot and overlays above both slots, then restores", () => {
  const src = fs.readFileSync(new URL("../src/utils/transitionPreview.js", import.meta.url), "utf8");
  assert.match(src, /raise\(nxt, top \+ 2\)/);
  assert.match(src, /const overlayZ = top \+ 4/);
  assert.doesNotMatch(src, /z-index:5\b/, "no overlay is left at the old z-index 5, under the slots");
  assert.match(src, /const onDone = \(\) => \{ lower\(nxt\); onDoneRaw\(\); \}/);
  assert.doesNotMatch(src, /\bmediaOf\(/, "the picture comes from visibleMedia, not the first img/video in the slot");
  assert.match(src, /visibleMedia\(cur\)/);
});
