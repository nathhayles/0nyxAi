// Run with: npm test
// Opening a reel whose video track was saved with gaps (trim/split/speed saved while later clips kept old start times) lays
// it end to end once, so the editor shows what the next save stores. Nothing else moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { packOnLoad, voiceTrouble } from "../src/utils/videoPack.js";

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

test("closing the gaps is refused when it would make a voice overlap the next one", () => {
  // scene 1 was cut to 3 s but still has its 6 s voice (already running past its scene); scene 2 starts 4 s later with its own
  // voice. Closing the gap would start scene 2 at 3 s, inside scene 1's voice: one more problem than the reel has now.
  const tracks = tl({
    video: [clip("a", "s1", 0, 0, 3), clip("b", "s2", 7, 0, 5)],
    voice: [{ id: "va", sceneId: "s1", startTime: 0.15, trimStart: 0, trimEnd: 6, duration: 6 }, { id: "vb", sceneId: "s2", startTime: 7.15, trimStart: 0, trimEnd: 4, duration: 4 }],
  });
  assert.equal(voiceTrouble(tracks), 1);
  assert.equal(packOnLoad(tracks), tracks, "left exactly as saved");
});

test("closing the gaps is allowed only when every voice fits afterwards", () => {
  const fits = tl({ video: [clip("a", "s1", 0, 0, 3), clip("b", "s2", 5, 0, 5)], voice: [{ id: "va", sceneId: "s1", startTime: 0.15, trimStart: 0, trimEnd: 2.5, duration: 2.5 }, { id: "vb", sceneId: "s2", startTime: 5.15, trimStart: 0, trimEnd: 4, duration: 4 }] });
  assert.deepEqual(starts(packOnLoad(fits), "video"), [["a", 0], ["b", 3]]);
  assert.equal(voiceTrouble(packOnLoad(fits)), 0);
  // a voice already runs past its scene and closing would not fix that: left as saved
  const noNew = tl({ video: [clip("a", "s1", 0, 0, 3), clip("b", "s2", 5, 0, 5)], voice: [{ id: "va", sceneId: "s1", startTime: 0.15, trimStart: 0, trimEnd: 6, duration: 6 }] });
  assert.equal(voiceTrouble(noNew), 1);
  assert.equal(packOnLoad(noNew), noNew);
});
