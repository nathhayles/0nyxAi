import { test } from "node:test";
import assert from "node:assert/strict";
import { musicRequestFields } from "../src/utils/musicPlacement.js";

test("no music clip: nothing is placed", () => {
  assert.deepEqual(musicRequestFields(null), { musicStartTime: 0, musicTrimStart: 0 });
  assert.deepEqual(musicRequestFields(undefined), { musicStartTime: 0, musicTrimStart: 0 });
});

test("a clip at the start of the file and the video sends zeros (the old behaviour)", () => {
  assert.deepEqual(musicRequestFields({ startTime: 0, trimStart: 0 }), { musicStartTime: 0, musicTrimStart: 0 });
});

test("a moved and trimmed clip sends where it sits on the timeline and where it starts in the file", () => {
  assert.deepEqual(musicRequestFields({ startTime: 0.9625, trimStart: 12.5, trimEnd: 40 }), { musicStartTime: 0.9625, musicTrimStart: 12.5 });
});

test("missing, negative or non-numeric values count as 0", () => {
  assert.deepEqual(musicRequestFields({}), { musicStartTime: 0, musicTrimStart: 0 });
  assert.deepEqual(musicRequestFields({ startTime: -2, trimStart: "x" }), { musicStartTime: 0, musicTrimStart: 0 });
  assert.deepEqual(musicRequestFields({ startTime: "1.5", trimStart: "2" }), { musicStartTime: 1.5, musicTrimStart: 2 });
});

test("the export request carries them (EditorV2 buildV2RenderRequest)", async () => {
  const { readFile } = await import("node:fs/promises");
  const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
  assert.match(src, /\.\.\.musicRequestFields\(musicClip\)/);
});
