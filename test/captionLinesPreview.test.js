import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { captionPerLineBox, captionBoxPreviewStyles, CAPTION_BOX_PAD_EM } from "../src/utils/captionPlacement.js";

describe("which previews get one snug, centred background per line (9:16 only, as in the export)", () => {
  test("solid, bold, crisp, dark, glass and bubble, when they have a colour", () => {
    for (const style of ["normal", "solid", "bold", "crisp", "dark", "glass", "bubble"]) assert.equal(captionPerLineBox("9:16", style, true), true, style);
  });
  test("looks with no background, karaoke, and every other ratio are left as they were", () => {
    for (const style of ["normal", "solid", "glass", "bubble"]) assert.equal(captionPerLineBox("9:16", style, false), false, `${style} without a colour`);
    for (const style of ["clean", "outline", "underline", "soft", "neon", "gradient", "tiktok", "typewriter", "karaoke"]) assert.equal(captionPerLineBox("9:16", style, true), false, style);
    for (const ratio of ["16:9", "1:1", "4:3", "3:4", "21:9", undefined]) assert.equal(captionPerLineBox(ratio, "solid", true), false, String(ratio));
  });
});

describe("the preview styles", () => {
  const base = { ratio: "9:16", style: "solid", bg: "rgba(0,0,0,0.85)", blur: false };
  test("the text box itself has no background or padding; the background is on the text inside it, per line", () => {
    const s = captionBoxPreviewStyles(base);
    assert.equal(s.outer.background, "transparent");
    assert.equal(s.outer.padding, 0);
    assert.equal(s.outer.border, "none");
    assert.equal(s.outer.textAlign, "center");
    assert.equal(s.outer.lineHeight, "normal", "lines must touch: no leading between the boxes");
    assert.equal(s.inner.background, "rgba(0,0,0,0.85)");
    assert.equal(s.inner.padding, `0 ${CAPTION_BOX_PAD_EM}em`, "small padding, at the sides, the same on every line");
    assert.equal(s.inner.boxDecorationBreak, "clone");
    assert.equal(s.inner.WebkitBoxDecorationBreak, "clone");
    assert.equal(s.inner.borderRadius, 0);
    assert.equal(s.inner.border, "none");
  });
  test("the padding is the same fraction of the font size the export uses", () => { assert.equal(CAPTION_BOX_PAD_EM, 0.32); });
  test("glass keeps its blur (on the per-line background); other looks have none", () => {
    assert.equal(captionBoxPreviewStyles({ ...base, style: "glass", blur: true }).inner.backdropFilter, "blur(6px)");
    assert.equal(captionBoxPreviewStyles(base).inner.backdropFilter, undefined);
  });
  test("a look that does not get per-line boxes returns null (the caller keeps its old styling)", () => {
    assert.equal(captionBoxPreviewStyles({ ...base, ratio: "16:9" }), null);
    assert.equal(captionBoxPreviewStyles({ ...base, style: "clean" }), null);
    assert.equal(captionBoxPreviewStyles({ ...base, bg: "transparent" }), null);
  });
});

describe("wiring", () => {
  test("the editor's caption preview uses it", async () => {
    const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.match(src, /captionBoxPreviewStyles\(/);
    assert.match(src, /import \{[^}]*captionBoxPreviewStyles[^}]*\} from "\.\.\/utils\/captionPlacement\.js"/);
  });
});
