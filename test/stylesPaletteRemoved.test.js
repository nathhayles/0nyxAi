// Run with: npm test
// The Styles > Custom tab's Custom Palette and Preset Palettes were removed (Nathan, 2026-12-15): they only saved scene.custom_palette,
// which nothing read. Stored custom_palette values on old reels are left alone. The brand panel's Extracted Palette ("Apply all") and
// every caption colour control stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const panel = await readFile(new URL("../src/components/StylesPanel.jsx", import.meta.url), "utf8");
const brand = await readFile(new URL("../src/components/BrandingPanel.jsx", import.meta.url), "utf8");

test("the palette code is gone from the Styles panel", () => {
  for (const dead of ["custom_palette", "customPalette", "setCustomPalette", "PRESET_PALETTES", "applyCustomPalette", "Preset Palettes", "Custom Palette", "custom-palette-note"]) {
    assert.ok(!panel.includes(dead), `StylesPanel still mentions ${dead}`);
  }
});
test("the caption colour controls are still there", () => {
  for (const kept of ["Text colour", "Background colour", "Background opacity", "Karaoke Highlight", "applyCustomCaption", "caption_highlight_color", "caption_bg_alpha"]) assert.ok(panel.includes(kept), `missing ${kept}`);
});
test("the brand panel's Extracted Palette and Apply all are untouched", () => {
  assert.match(brand, /Extracted Palette/);
  assert.match(brand, /Apply all palette colors to brand/);
  assert.match(brand, /logo_palette/);
});
test("nothing in the editor reads or writes custom_palette", async () => {
  for (const f of ["../src/pages/EditorV2.jsx", "../src/reducers/timelineReducer.js", "../src/components/StoryboardPanel.jsx"]) {
    assert.ok(!(await readFile(new URL(f, import.meta.url), "utf8")).includes("custom_palette"), f);
  }
});
