// Run with: npm test
// Caption background opacity: the colour maths shared by the editor preview, the slider and the export payload.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseColor, withAlpha, bgAlphaOf, previewBg, clampAlpha, styleHasBg, CAPTION_STYLES_WITH_BG } from "../src/utils/captionBg.js";

test("parseColor: hex (3, 6, 8 digits), rgb(), rgba(), transparent, junk", () => {
  assert.deepEqual(parseColor("#ff8000"), { r: 255, g: 128, b: 0, a: 1 });
  assert.deepEqual(parseColor("#f80"), { r: 255, g: 136, b: 0, a: 1 });
  assert.deepEqual(parseColor("#00000080"), { r: 0, g: 0, b: 0, a: 128 / 255 });
  assert.deepEqual(parseColor("rgb(1, 2, 3)"), { r: 1, g: 2, b: 3, a: 1 });
  assert.deepEqual(parseColor("rgba(1,2,3,0.25)"), { r: 1, g: 2, b: 3, a: 0.25 });
  assert.deepEqual(parseColor("rgba(0,0,0,.5)"), { r: 0, g: 0, b: 0, a: 0.5 });
  assert.equal(parseColor("transparent"), null);
  assert.equal(parseColor("red"), null);
  assert.equal(parseColor(""), null);
  assert.equal(parseColor(undefined), null);
});

test("withAlpha replaces only the alpha and keeps the colour", () => {
  assert.equal(withAlpha("rgba(10,20,30,0.9)", 0.4), "rgba(10,20,30,0.4)");
  assert.equal(withAlpha("#000000", 0.5), "rgba(0,0,0,0.5)");
  assert.equal(withAlpha("rgb(255,255,255)", 0), "rgba(255,255,255,0)");
  assert.equal(withAlpha("rgba(0,0,0,0.3)", 1), "rgba(0,0,0,1)");
});

test("withAlpha leaves a transparent or unreadable colour alone (no box appears from nothing)", () => {
  assert.equal(withAlpha("transparent", 1), "transparent");
  assert.equal(withAlpha("", 1), "");
  assert.equal(withAlpha("red", 0.5), "red");
});

test("withAlpha with no chosen opacity returns the colour untouched (existing reels look the same)", () => {
  for (const c of ["rgba(0,0,0,0.82)", "#123456", "transparent", "rgb(1,2,3)"]) {
    assert.equal(withAlpha(c, null), c);
    assert.equal(withAlpha(c, undefined), c);
  }
});

test("bgAlphaOf: what the export draws today (rgba alpha, 82% for a hex colour, 1 for rgb(), 0 for transparent)", () => {
  assert.equal(bgAlphaOf("rgba(0,0,0,0.82)"), 0.82);
  assert.equal(bgAlphaOf("rgba(0,0,0,0.3)"), 0.3);
  assert.equal(bgAlphaOf("#000000"), 0.82);
  assert.equal(bgAlphaOf("#000"), 0.82);
  assert.ok(Math.abs(bgAlphaOf("#00000080") - 128 / 255) < 1e-9, "#rrggbbaa: its own alpha digits (the export reads them now)");
  assert.equal(bgAlphaOf("rgb(0,0,0)"), 1);
  assert.equal(bgAlphaOf("transparent"), 0);
  assert.equal(bgAlphaOf(""), 0);
});

test("clampAlpha mirrors the backend: 0..1, junk = not chosen", () => {
  assert.equal(clampAlpha(0.5), 0.5);
  assert.equal(clampAlpha("0.25"), 0.25);
  assert.equal(clampAlpha(7), 1);
  assert.equal(clampAlpha(-3), 0);
  assert.equal(clampAlpha(0), 0);
  for (const junk of [null, undefined, "", "abc", NaN, true, {}]) assert.equal(clampAlpha(junk), null, String(junk));
});

test("which caption styles have a background", () => {
  assert.deepEqual([...CAPTION_STYLES_WITH_BG].sort(), ["bold", "bubble", "crisp", "dark", "glass", "karaoke", "normal", "solid"]);
  for (const s of ["solid", "bold", "glass", "dark", "crisp", "karaoke", "bubble", "normal"]) assert.equal(styleHasBg(s, "rgba(0,0,0,0.8)"), true, s);
  for (const s of ["clean", "outline", "underline", "soft", "neon", "gradient", "tiktok", "typewriter"]) assert.equal(styleHasBg(s, "rgba(0,0,0,0.8)"), false, s);
  assert.equal(styleHasBg("solid", "transparent"), false, "a transparent background has nothing to fade");
  assert.equal(styleHasBg(undefined, "rgba(0,0,0,0.8)"), true, "no style set = normal");
});

test("previewBg: the colour the editor preview paints (a hex colour at the export's 82%; a chosen opacity wins)", () => {
  assert.equal(previewBg("#000000", null), "rgba(0,0,0,0.82)");
  assert.equal(previewBg("#fff", undefined), "rgba(255,255,255,0.82)");
  assert.equal(previewBg("#000000", 0.3), "rgba(0,0,0,0.3)");
  assert.equal(previewBg("#000000", 0), "rgba(0,0,0,0)");
  assert.equal(previewBg("#00000080", null), "#00000080", "8-digit hex: untouched, the browser draws its alpha digits");
  assert.equal(previewBg("rgba(0,0,0,0.6)", null), "rgba(0,0,0,0.6)", "rgba untouched");
  assert.equal(previewBg("rgb(0,0,0)", null), "rgb(0,0,0)", "rgb() untouched (the export draws it opaque)");
  assert.equal(previewBg("transparent", 1), "transparent");
  assert.equal(previewBg("", null), "");
});
