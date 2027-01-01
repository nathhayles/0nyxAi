import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clipBackground } from "../src/utils/clipBackground.js";

const base = { thumbnail: "https://x/t.jpg", isAudio: false, trackColor: "#a855f7", trackDimColor: "#222", trackKey: "video" };

test("a video clip keeps its thumbnail whether or not it is selected", () => {
  for (const selected of [true, false]) assert.match(clipBackground({ ...base, selected }), /^url\("https:\/\/x\/t\.jpg"\)/);
});

test("clips without a picture keep the colour, which changes with selection", () => {
  assert.notEqual(clipBackground({ ...base, thumbnail: null, selected: true }), clipBackground({ ...base, thumbnail: null, selected: false }));
  assert.match(clipBackground({ ...base, isAudio: true, selected: false }), /^var\(--clip-video/);
});

test("the clip block never mixes the background shorthand with backgroundImage", () => {
  const src = readFileSync(new URL("../src/components/SequencerPanel.jsx", import.meta.url), "utf8");
  const block = src.slice(src.indexOf("function ClipBlock"), src.indexOf("Trim handle — left"));
  assert.ok(!block.includes("backgroundImage"));
});
