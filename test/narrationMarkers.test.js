// Run with: npm test
// Timing markers like "**[00:00–00:07]**" are not words: never spoken or
// captioned (mirrors the backend's test/script-timecode-markers.test.js), and
// any asterisks still in the narration are shown bold red in the narration box.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { stripNarrationTags, stripScriptMarkers } from "../src/utils/narrationTags.js";
import { splitAsterisks } from "../src/utils/asterisks.js";

test("the reported marker never reaches the voice or the captions", () => {
  assert.equal(stripNarrationTags("**[00:00–00:07]** Welcome to the show."), "Welcome to the show.");
});

test("common shapes of a timing marker", () => {
  const cases = {
    "[0:00-0:07] Hello there.": "Hello there.",
    "[00:00 – 00:07]: Hello there.": "Hello there.",
    "**[00:07–00:14]:** Hello there.": "Hello there.",
    "**[00:07–00:14]**: Hello there.": "Hello there.",
    "(00:00–00:07) Hello there.": "Hello there.",
    "**00:00–00:07** Hello there.": "Hello there.",
    "[00:05] Hello there.": "Hello there.",
    "[00:00–00:07 s] Hello there.": "[00:00–00:07 s] Hello there.",
    "[1:02:03.5 - 1:02:09] Hello there.": "Hello there.",
    "[00:00–00:07] One. [00:07–00:14] Two.": "One. Two.",
    "**[00:00–00:07]** @Opal: Hi, I'm Opal.": "Hi, I'm Opal.",
  };
  for (const [input, want] of Object.entries(cases)) assert.equal(stripNarrationTags(input), want, input);
});

test("real words with times in them are untouched", () => {
  for (const s of ["Meet me at 10:30 sharp.", "The ratio is 3:2.", "Call (10:30) is moved.", "Scene 2: the reveal.", "He ran 4:20 in the mile.", "Use **bold** sparingly."]) {
    assert.equal(stripNarrationTags(s), s, s);
  }
});

test("stripScriptMarkers changes nothing but the markers", () => {
  const script = "Scene 1: @Opal waves.\n**[00:00–00:07]** @Opal: Hi.\n\nScene 2: City.\n**[00:07–00:14]** The city never sleeps.";
  assert.equal(stripScriptMarkers(script), "Scene 1: @Opal waves.\n@Opal: Hi.\n\nScene 2: City.\nThe city never sleeps.");
});

test("the frontend and backend copies of the marker rule are the same text", () => {
  const rule = (f) => {
    const src = fs.readFileSync(f, "utf8");
    return src.slice(src.indexOf("const TC_TIME"), src.indexOf("export function stripScriptMarkers")).replace(/\s+/g, "");
  };
  const back = "/srv/onyx/backend/lib/resolveTaggedEntities.js";
  if (!fs.existsSync(back)) return; // only checkable where both repos are on disk
  assert.equal(rule(new URL("../src/utils/narrationTags.js", import.meta.url).pathname), rule(back));
});

test("splitAsterisks: every asterisk is its own flagged piece, the rest is untouched", () => {
  assert.deepEqual(splitAsterisks("plain"), [{ text: "plain", hot: false }]);
  assert.deepEqual(splitAsterisks("a **b** c"), [
    { text: "a ", hot: false }, { text: "**", hot: true }, { text: "b", hot: false }, { text: "**", hot: true }, { text: " c", hot: false },
  ]);
  assert.deepEqual(splitAsterisks("*"), [{ text: "*", hot: true }]);
  assert.deepEqual(splitAsterisks(""), []);
  assert.equal(splitAsterisks("x * y ** z").map((p) => p.text).join(""), "x * y ** z");
});

test("the narration box turns the highlight on", () => {
  const box = fs.readFileSync(new URL("../src/components/CharacterTagTextarea.jsx", import.meta.url), "utf8");
  const panel = fs.readFileSync(new URL("../src/components/StoryboardPanel.jsx", import.meta.url), "utf8");
  assert.match(box, /highlightAsterisks/);
  assert.match(box, /splitAsterisks/);
  assert.match(panel, /placeholder="Narration"[\s\S]{0,200}highlightAsterisks|highlightAsterisks[\s\S]{0,200}placeholder="Narration"/);
});
