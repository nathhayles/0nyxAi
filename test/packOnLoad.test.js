// Run with: npm test
// Opening a reel whose video track was saved with gaps (trim/split/speed saved while later clips kept old start times) lays
// it end to end once, so the editor shows what the next save stores. Nothing else moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { packOnLoad } from "../src/utils/videoPack.js";

const clip = (id, sceneId, startTime, trimStart, trimEnd, extra = {}) => ({ id, sceneId, startTime, trimStart, trimEnd, duration: 5, ...extra });
const tl = (o) => [{ key: "video", clips: o.video }, { key: "voiceover", clips: o.voice || [] }, { key: "music", clips: o.music || [] }, { key: "sfx", clips: o.sfx || [] }, { key: "fx", clips: o.fx || [] }, { key: "broll", clips: o.broll || [] }];
const starts = (tracks, key) => tracks.find((t) => t.key === key).clips.map((c) => [c.id, c.startTime]);

test("a trimmed clip saved with stale start times closes up; voice follows its scene; nothing else moves", () => {
  const tracks = tl({
    video: [clip("a", "s1", 0, 0, 3.59), clip("b", "s2", 5.04, 0, 5.04), clip("c", "s3", 10.08, 0, 5.04)],
    voice: [{ id: "vb", sceneId: "s2", startTime: 5.19, trimStart: 0, trimEnd: 4, duration: 4 }],
    music: [{ id: "m", startTime: 0, duration: 15 }], sfx: [{ id: "x", startTime: 6, duration: 1 }], fx: [{ id: "t", startTime: 2, duration: 3 }], broll: [{ id: "r", startTime: 7, duration: 2 }],
  });
  const out = packOnLoad(tracks);
  assert.deepEqual(starts(out, "video"), [["a", 0], ["b", 3.59], ["c", 8.63]]);
  assert.deepEqual(starts(out, "voiceover"), [["vb", 3.74]], "the voice keeps its 0.15 s offset inside its scene");
  for (const k of ["music", "sfx", "fx", "broll"]) assert.deepEqual(out.find((t) => t.key === k), tracks.find((t) => t.key === k), k);
});

test("an already end-to-end track is returned as the very same array (no change, no re-render)", () => {
  const tracks = tl({ video: [clip("a", "s1", 0, 0, 4), clip("b", "s2", 4, 0, 5)] });
  assert.equal(packOnLoad(tracks), tracks);
});

test("the editor applies it once when a saved timeline is opened", () => {
  const src = fs.readFileSync(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
  assert.match(src, /type: "LOAD_STATE", state: \{ \.\.\.timelineToLoad, tracks: packOnLoad\(timelineToLoad\.tracks\) \}/);
});
