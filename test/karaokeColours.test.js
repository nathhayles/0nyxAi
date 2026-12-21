// Run with: npm test
// Karaoke has one colour rule in preview AND export: scene value, else the brand's, else the default; text colour for every word, the
// highlight colour only for the word being spoken (backend test/karaoke-colours.test.js measures the export's frames). The export
// request used to leave the scene's highlight colour out, so the Custom tab's "Karaoke Highlight" showed in the preview but the
// export used only the brand's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const editor = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");

test("the export request carries the scene's highlight colour, falling back to the brand's, as the preview does", () => {
  assert.match(editor, /caption_highlight_color:\s*scene\.caption_highlight_color \|\| brand\?\.caption_highlight_color \|\| undefined/);
});
test("the preview reads the same chain: scene, then brand, then yellow", () => {
  assert.match(editor, /captionScene\.caption_highlight_color \|\| brand\?\.caption_highlight_color \|\| '#ffe566'/);
});
test("the preview lights only the word being spoken (the others inherit the text colour)", () => {
  // with the fill option off the lit word's text is the highlight colour; with it on, black/white on a highlight-coloured pill
  assert.match(editor, /color: isActive \? \(fill \? contrastText\(highlightColor\) : highlightColor\) : 'inherit'/);
});
