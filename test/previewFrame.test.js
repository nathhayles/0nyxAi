// Run with: npm test
// The preview must keep the reel's shape whatever the window size.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { previewFrameStyle } from "../src/utils/previewFrame.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

test("every ratio is sized from both axes of the frame area", () => {
  for (const [ratio, w, h] of [["9:16", 9, 16], ["1:1", 1, 1], ["16:9", 16, 9], ["21:9", 21, 9]]) {
    const s = previewFrameStyle(ratio);
    assert.equal(s.width, `min(100cqw, calc(100cqh * ${w} / ${h}))`);
    assert.equal(s.height, "auto");
    assert.equal(s.aspectRatio, `${w}/${h}`);
  }
  assert.equal(previewFrameStyle("odd").aspectRatio, "9/16");
});

test("the editor uses it, inside a size container", () => {
  assert.match(read("../src/pages/EditorV2.jsx"), /\.\.\.previewFrameStyle\(ratio\)/);
  assert.match(read("../src/styles/editorPolish.css"), /\.onyx-frame-area \{[^}]*container-type: size/);
});
