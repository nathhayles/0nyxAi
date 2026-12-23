// Run with: npm test
// A head trim moves a voice's start. The reducer keeps that start inside the
// voice's scene, so the trim has to stop at the same edge; otherwise the cut
// happens but the move is pulled back, and the audio slides under the handle.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { trimStartActions } from "../src/utils/clipTiming.js";
import { timelineReducer, makeInitialState, voiceStartBounds } from "../src/reducers/timelineReducer.js";

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);

// One scene from 3.5 s to 9.5 s with an 8 s voice on it.
function setup(voice) {
  const s = makeInitialState();
  const video = { id: "v", sceneId: "s1", startTime: 3.5, trimStart: 0, trimEnd: 6, duration: 6 };
  const vo = { id: "a", sceneId: "s1", trimStart: 0, trimEnd: 8, duration: 8, sourceDuration: 8, ...voice };
  return { ...s, tracks: s.tracks.map((t) => (t.key === "video" ? { ...t, clips: [video] } : t.key === "voiceover" ? { ...t, clips: [vo] } : t)) };
}
const voiceOf = (s) => s.tracks.find((t) => t.key === "voiceover").clips[0];
const videoOf = (s) => s.tracks.find((t) => t.key === "video").clips;

// What the panel dispatches for one mouse move of a left trim.
function headTrim(state, dSec) {
  const clip = { ...voiceOf(state), trackKey: "voiceover" };
  const bounds = voiceStartBounds(videoOf(state), clip.sceneId);
  return trimStartActions(clip, dSec, "g", bounds).reduce((s, a) => timelineReducer(s, a), state);
}
// Timeline time at which the source's first second is heard: a head trim must never move it.
const anchor = (c) => c.startTime - c.trimStart;

test("trimming in past the scene end stops at the edge and keeps the audio in place", () => {
  const before = setup({ startTime: 7.5 });
  const after = voiceOf(headTrim(before, 3));
  near(after.startTime, 9.4, "start stops 0.1 s before the scene ends");
  near(after.trimStart, 1.9, "only as much is cut as the start moved");
  near(anchor(after), anchor(voiceOf(before)), "audio did not slide");
});

test("dragging the handle out past the scene start stops at the edge too", () => {
  const before = setup({ startTime: 4.5, trimStart: 3, trimEnd: 8 });
  const after = voiceOf(headTrim(before, -3));
  near(after.startTime, 3.5, "start stops at the scene start");
  near(after.trimStart, 2, "only 1 s is revealed");
  near(anchor(after), anchor(voiceOf(before)), "audio did not slide");
});

test("a trim that stays inside the scene is unchanged", () => {
  const after = voiceOf(headTrim(setup({ startTime: 4 }), 2));
  near(after.startTime, 6, "start");
  near(after.trimStart, 2, "trimStart");
});

test("a voice with no scene has no limits", () => {
  assert.equal(voiceStartBounds([], "s1"), null);
});

test("the panel passes the voice's limits into the left trim", () => {
  const src = fs.readFileSync(new URL("../src/components/SequencerPanel.jsx", import.meta.url), "utf8");
  assert.match(src, /voiceStartBounds\(videoTrack\?\.clips, clip\.sceneId\)/);
  assert.match(src, /trimStartActions\(clip, dSec, gesture, bounds\)/);
});
