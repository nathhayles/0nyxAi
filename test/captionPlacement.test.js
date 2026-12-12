import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { REELS_SAFE_ZONE, resolveCaptionPosition, captionPreviewPosition, captionPreviewMaxWidth, captionPreviewBoxSizing } from "../src/utils/captionPlacement.js";
import { PLATFORM_SAFE_ZONES } from "../src/data/platformSafeZones.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

test("caption margins are exactly the Instagram/Facebook Reels safe zone, so the overlay and the caption cannot drift apart", () => {
  const ig = PLATFORM_SAFE_ZONES.instagram;
  assert.equal(REELS_SAFE_ZONE.top, ig.top);
  assert.equal(REELS_SAFE_ZONE.bottom, ig.bottom);
  assert.equal(REELS_SAFE_ZONE.side, ig.right);
  assert.deepEqual({ ...REELS_SAFE_ZONE }, { top: 11.5, bottom: 21.9, side: 12.5 });
});

test("default position: middle on 9:16, bottom on every other ratio; an explicit choice always wins", () => {
  for (const none of [undefined, null, "", "nonsense"]) {
    assert.equal(resolveCaptionPosition(none, "9:16"), "middle");
    for (const r of ["16:9", "1:1", "4:3", "3:4", "21:9", undefined]) assert.equal(resolveCaptionPosition(none, r), "bottom");
  }
  for (const r of ["9:16", "16:9"]) {
    assert.equal(resolveCaptionPosition("top", r), "top");
    assert.equal(resolveCaptionPosition("bottom", r), "bottom");
    assert.equal(resolveCaptionPosition("middle", r), "middle");
    assert.equal(resolveCaptionPosition("center", r), "middle");
  }
});

test("preview position on 9:16 is the safe margin, with the Safe Zone overlay on OR off (it takes no platform)", () => {
  assert.deepEqual(captionPreviewPosition("top", "9:16"), { top: "11.5%" });
  assert.deepEqual(captionPreviewPosition("bottom", "9:16"), { bottom: "21.9%" });
  assert.deepEqual(captionPreviewPosition("middle", "9:16"), { top: "50%", transform: "translateY(-50%)" });
  assert.deepEqual(captionPreviewPosition(undefined, "9:16"), captionPreviewPosition("middle", "9:16"));
  assert.equal(captionPreviewPosition.length, 2, "no third argument: nothing about the overlay can change it");
});

test("preview position on other ratios is unchanged: flush to the edge, bottom by default", () => {
  assert.deepEqual(captionPreviewPosition("top", "16:9"), { top: 0 });
  assert.deepEqual(captionPreviewPosition("bottom", "16:9"), { bottom: 0 });
  assert.deepEqual(captionPreviewPosition("middle", "16:9"), { top: "50%", transform: "translateY(-50%)" });
  assert.deepEqual(captionPreviewPosition(undefined, "16:9"), { bottom: 0 });
  assert.deepEqual(captionPreviewPosition("top", "1:1"), { top: 0 });
});

test("preview text width: 75% on 9:16 (centred text then clears the 12.5% right column), 92% elsewhere", () => {
  assert.equal(captionPreviewMaxWidth("9:16"), "75%");
  assert.equal(captionPreviewMaxWidth("16:9"), "92%");
  assert.equal(100 - 2 * REELS_SAFE_ZONE.side, 75);
});

test("EditorV2 preview uses the shared helpers and no longer depends on the Safe Zone overlay for caption placement", () => {
  const src = read("../src/pages/EditorV2.jsx");
  assert.match(src, /captionPreviewPosition\(cPos, ratio\)/);
  assert.match(src, /captionPreviewMaxWidth\(ratio\)/);
  const block = src.slice(src.indexOf("const cPos"), src.indexOf("const STYLE_DEFAULTS"));
  assert.doesNotMatch(block, /safeZone/);
  assert.doesNotMatch(block, /PLATFORM_SAFE_ZONES/);
  assert.match(block, /resolveCaptionPosition\(captionScene\.caption_position \|\| brand\?\.caption_position, ratio\)/);
});

test("export payload no longer stamps a 'bottom' default (the backend resolves it per ratio)", () => {
  const src = read("../src/pages/EditorV2.jsx");
  assert.doesNotMatch(src, /caption_position:\s*scene\.caption_position \|\| brand\?\.caption_position \|\| "bottom"/);
  assert.match(src, /caption_position:\s*scene\.caption_position \|\| brand\?\.caption_position \|\| undefined/);
});

test("brand panel: a new brand has NO stored caption position (unset), and shows what unset means", () => {
  const src = read("../src/components/BrandingPanel.jsx");
  assert.doesNotMatch(src, /caption_position: "bottom"/);
  assert.doesNotMatch(src, /caption_position:\s+b\.caption_position \|\| "bottom"/);
  assert.match(src, /caption_position:\s+b\.caption_position \|\| ""/);
  assert.match(src, /middle on 9:16, bottom on other ratios/i);
});

test("styles panel: the custom-caption editor does not stamp 'bottom' on scenes unless the user picked one", () => {
  const src = read("../src/components/StylesPanel.jsx");
  assert.doesNotMatch(src, /position: _s\.caption_position \|\| _b\.caption_position \|\| "bottom"/);
  assert.match(src, /position: _s\.caption_position \|\| _b\.caption_position \|\| ""/);
  assert.match(src, /\.\.\.\(customCaption\.position \? \{ caption_position: customCaption\.position \} : \{\}\)/);
  assert.doesNotMatch(src, /caption_position: customCaption\.position,/);
});

test("9:16 preview box is border-box, so the 75% limit includes the caption's own padding and border (a real browser measured 84% without it)", () => {
  assert.equal(captionPreviewBoxSizing("9:16"), "border-box");
  for (const r of ["16:9", "1:1", "4:3", "3:4", "21:9", undefined]) assert.equal(captionPreviewBoxSizing(r), "content-box");   // the CSS default: unchanged
  const src = read("../src/pages/EditorV2.jsx");
  assert.match(src, /boxSizing: captionPreviewBoxSizing\(ratio\)/);
});
