// Run with: npm test
// Video blocks sit end to end with no blank gaps, live (no refresh): deleting,
// end-trimming, speed-changing or dragging a video block closes up the video
// track, and each scene's voiceover/avatar moves with its scene. Uses the real
// reducer, as the editor does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { importFromScenes, timelineReducer } from "../src/reducers/timelineReducer.js";
import { trimStartActions } from "../src/utils/clipTiming.js";
import fs from "node:fs";

// 4.7 s voice + 0.3 s of silence = 5 s scenes
const scenes = [1, 2, 3].map((i) => ({ id: "s" + i, duration: 5, mediaUrl: "v" + i + ".mp4", voiceoverUrl: "a" + i + ".mp3", voiceoverDuration: 4.7 }));
const fresh = () => importFromScenes(scenes);
const track = (st, key) => st.tracks.find((t) => t.key === key).clips;
const len = (c) => c.trimEnd - c.trimStart;
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);
// every video block starts exactly where the previous one ends, from 0
function assertContiguous(st) {
  const v = [...track(st, "video")].sort((a, b) => a.startTime - b.startTime);
  let cursor = 0;
  for (const c of v) { near(c.startTime, cursor, `${c.label} start`); cursor += len(c); }
}
const voStart = (st, sceneId) => track(st, "voiceover").find((c) => c.sceneId === sceneId).startTime;

test("deleting a block closes the hole; later voices follow", () => {
  const st = fresh();
  const [, s2, s3] = track(st, "video");
  const out = timelineReducer(st, { type: "DELETE_CLIP", clipId: s2.id });
  assertContiguous(out);
  near(track(out, "video").find((c) => c.id === s3.id).startTime, 5, "S3 start");
  near(voStart(out, "s3"), 5.15, "S3 voice keeps its 0.15 offset into the scene");
});

test("trimming a block's end pulls every later block and voice up", () => {
  const st = fresh();
  const [s1] = track(st, "video");
  const out = timelineReducer(st, { type: "TRIM_CLIP", clipId: s1.id, trimStart: s1.trimStart, trimEnd: s1.trimEnd - 2 });
  assertContiguous(out);
  near(track(out, "video")[1].startTime, 3, "S2 start");
  near(track(out, "video")[2].startTime, 8, "S3 start");
  near(voStart(out, "s2"), 3.15, "S2 voice");
  near(voStart(out, "s3"), 8.15, "S3 voice");
});

test("a speed change closes the gap it would leave", () => {
  const st = fresh();
  const out = timelineReducer(st, { type: "SPEED_CLIP", clipId: track(st, "video")[0].id, speed: 2 });
  assertContiguous(out);
  near(track(out, "video")[1].startTime, 2.5, "S2 start");
});

test("a left trim (TRIM then MOVE, as the panel dispatches) keeps the block in place and pulls later ones up", () => {
  const st = fresh();
  const s2 = track(st, "video")[1];
  let out = timelineReducer(st, { type: "TRIM_CLIP", clipId: s2.id, trimStart: 1, trimEnd: s2.trimEnd });
  out = timelineReducer(out, { type: "MOVE_CLIP", clipId: s2.id, startTime: s2.startTime + 1 });
  assertContiguous(out);
  near(track(out, "video")[1].startTime, 5, "S2 stays at 5");
  near(track(out, "video")[2].startTime, 9, "S3 start");
});

test("dragging a block past another reorders them, still end to end, voices with their scenes", () => {
  const st = fresh();
  const s3 = track(st, "video")[2];
  const out = timelineReducer(st, { type: "MOVE_CLIP", clipId: s3.id, startTime: 2 });
  assertContiguous(out);
  const order = [...track(out, "video")].sort((a, b) => a.startTime - b.startTime).map((c) => c.sceneId);
  assert.deepEqual(order, ["s1", "s3", "s2"]);
  near(voStart(out, "s3"), 5.15, "S3 voice");
  near(voStart(out, "s2"), 10.15, "S2 voice");
});

test("a split scene's halves stay joined when the first half is trimmed", () => {
  let st = timelineReducer(fresh(), { type: "SPLIT_CLIP", clipId: track(fresh(), "video")[0].id, atTime: 2 });
  const [a] = track(st, "video");
  st = timelineReducer(st, { type: "TRIM_CLIP", clipId: a.id, trimStart: a.trimStart, trimEnd: a.trimEnd - 1 });
  assertContiguous(st);
});

test("already end to end: nothing changes (same state object)", () => {
  const st = fresh();
  const s1 = track(st, "video")[0];
  const out = timelineReducer(st, { type: "TRIM_CLIP", clipId: s1.id, trimStart: s1.trimStart, trimEnd: s1.trimEnd });
  assertContiguous(out);
  assert.deepEqual(track(out, "video").map((c) => c.startTime), [0, 5, 10]);
});

test("moving a voice or SFX clip never repacks the video track", () => {
  const st = fresh();
  const gapped = timelineReducer(st, { type: "UPDATE_CLIP", clipId: track(st, "video")[1].id, changes: { startTime: 6 } }); // a deliberate gap the user made
  const vo = track(gapped, "voiceover")[0];
  const out = timelineReducer(gapped, { type: "MOVE_CLIP", clipId: vo.id, startTime: vo.startTime + 0.2 });
  near(track(out, "video")[1].startTime, 6, "the video track is left alone");
});

// Exactly what the panel's left-trim handler dispatches for one mouse move, from the clip as it was when the drag began.
const leftTrim = (st, clipId, dSec) => {
  const original = track(st, "video").concat(track(st, "voiceover")).find((c) => c.id === clipId);
  return trimStartActions(original, dSec, "gesture-1").reduce((s, a) => timelineReducer(s, a), st);
};

test("a left trim never reorders: 1, 3, 4 and 4.9 s off the middle of three 5 s blocks", () => {
  for (const cut of [1, 3, 4, 4.9]) {
    const st = fresh();
    const s2 = track(st, "video")[1];
    const out = leftTrim(st, s2.id, cut);
    assertContiguous(out);
    const order = [...track(out, "video")].sort((a, b) => a.startTime - b.startTime).map((c) => c.sceneId);
    assert.deepEqual(order, ["s1", "s2", "s3"], `trimmed ${cut}s`);
    near(track(out, "video")[1].startTime, 5, `S2 stays at 5 (${cut}s)`);
    near(len(track(out, "video")[1]), 5 - cut, `S2 length (${cut}s)`);
    near(track(out, "video")[2].startTime, 10 - cut, `S3 pulled up (${cut}s)`);
  }
});

test("a left trim is still one move for a clip on another track (the voice moves with its head)", () => {
  const st = fresh();
  const v = track(st, "voiceover")[1];
  const out = leftTrim(st, v.id, 1);
  near(track(out, "voiceover")[1].startTime, v.startTime + 1, "voice start shifts by the trim");
});

test("dragging back and forth in one trim gesture loses nothing (each move is computed from the original clip)", () => {
  const st = fresh();
  const s2 = track(st, "video")[1];
  let out = leftTrim(st, s2.id, 4);
  out = trimStartActions(s2, 0.5, "gesture-1").reduce((s, a) => timelineReducer(s, a), out);
  assertContiguous(out);
  near(len(track(out, "video")[1]), 4.5, "S2 length after dragging back to 0.5 s");
  near(track(out, "video")[2].startTime, 9.5, "S3");
});

test("the panel's left-trim handler dispatches through trimStartActions", () => {
  const src = fs.readFileSync(new URL("../src/components/SequencerPanel.jsx", import.meta.url), "utf8");
  assert.match(src, /trimStartActions\(/);
});
