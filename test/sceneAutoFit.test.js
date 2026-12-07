// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { fitSceneDuration, anchorVoiceoverClips, VOICEOVER_OFFSET } from "../src/utils/sceneAutoFit.js";
import { timelineReducer, makeInitialState, makeClip } from "../src/reducers/timelineReducer.js";

test("longer video: the scene grows to the video's length", () => {
  assert.deepEqual(fitSceneDuration({ mediaType: "video", videoDuration: 10.04, currentDuration: 3 }),
    { duration: 10.04, changed: true, keptForVoiceover: false });
});

test("shorter video: the scene shrinks to the video's length", () => {
  assert.deepEqual(fitSceneDuration({ mediaType: "video", videoDuration: 5, currentDuration: 8 }),
    { duration: 5, changed: true, keptForVoiceover: false });
});

test("scene with a voiceover: never shorter than the voiceover", () => {
  // 5 s video, 6.2 s voiceover -> scene stays at voiceover + its 0.15 s offset
  assert.deepEqual(fitSceneDuration({ mediaType: "video", videoDuration: 5, currentDuration: 7.7, voiceoverDuration: 6.2 }),
    { duration: 6.35, changed: true, keptForVoiceover: true });
  // video longer than the voiceover: the video wins, no notice
  assert.deepEqual(fitSceneDuration({ mediaType: "video", videoDuration: 10, currentDuration: 7.7, voiceoverDuration: 6.2 }),
    { duration: 10, changed: true, keptForVoiceover: false });
  assert.equal(VOICEOVER_OFFSET, 0.15);
});

test("image: keeps the scene's current duration", () => {
  assert.deepEqual(fitSceneDuration({ mediaType: "image", videoDuration: null, currentDuration: 4 }),
    { duration: 4, changed: false, keptForVoiceover: false });
});

test("unreadable video length: keeps the current duration (no assumed default)", () => {
  assert.deepEqual(fitSceneDuration({ mediaType: "video", videoDuration: null, currentDuration: 4 }),
    { duration: 4, changed: false, keptForVoiceover: false });
  assert.equal(fitSceneDuration({ mediaType: "video", videoDuration: NaN, currentDuration: 4 }).changed, false);
});

test("same length: nothing to change", () => {
  assert.equal(fitSceneDuration({ mediaType: "video", videoDuration: 5, currentDuration: 5 }).changed, false);
});

// The ripple: EditorV2's updateScene sends RESIZE_CLIP_REFLOW with the fitted
// duration for the scene's video clip -- every later clip on every track moves.
function timelineWith(scenes) {
  let state = makeInitialState();
  let t = 0;
  for (const [i, len] of scenes.entries()) {
    const id = `s${i + 1}`;
    state.tracks.find((x) => x.key === "video").clips.push(makeClip({ id: `v${i + 1}`, trackKey: "video", sceneId: id, startTime: t, duration: len, trimStart: 0, trimEnd: len }));
    state.tracks.find((x) => x.key === "voiceover").clips.push(makeClip({ id: `vo${i + 1}`, trackKey: "voiceover", sceneId: id, startTime: t + 0.15, duration: 1, trimStart: 0, trimEnd: 1 }));
    t += len;
  }
  return state;
}
const starts = (state, key) => state.tracks.find((x) => x.key === key).clips.map((c) => [c.id, c.startTime, c.trimEnd - c.trimStart]);

test("rippling: fitting scene 2 moves scenes 3-5 (and their voiceovers) with no overlap or gap", () => {
  const before = timelineWith([3, 3, 3, 3, 3]);
  const fit = fitSceneDuration({ mediaType: "video", videoDuration: 10, currentDuration: 3 });
  const after = timelineReducer(before, { type: "RESIZE_CLIP_REFLOW", clipId: "v2", changes: { duration: fit.duration, trimStart: 0, trimEnd: fit.duration } });
  assert.deepEqual(starts(after, "video"), [["v1", 0, 3], ["v2", 3, 10], ["v3", 13, 3], ["v4", 16, 3], ["v5", 19, 3]]);
  assert.deepEqual(starts(after, "voiceover").map(([id, s]) => [id, Math.round(s * 100) / 100]),
    [["vo1", 0.15], ["vo2", 3.15], ["vo3", 13.15], ["vo4", 16.15], ["vo5", 19.15]]);
  const v = after.tracks.find((x) => x.key === "video").clips;
  for (let i = 1; i < v.length; i++) assert.equal(v[i].startTime, v[i - 1].startTime + (v[i - 1].trimEnd - v[i - 1].trimStart));
});

test("rippling: shrinking a scene pulls later scenes back", () => {
  const after = timelineReducer(timelineWith([3, 8, 3, 3]), { type: "RESIZE_CLIP_REFLOW", clipId: "v2", changes: { duration: 5, trimStart: 0, trimEnd: 5 } });
  assert.deepEqual(starts(after, "video"), [["v1", 0, 3], ["v2", 3, 5], ["v3", 8, 3], ["v4", 11, 3]]);
});

test("anchorVoiceoverClips: voiceovers follow their scene's start after a reload", () => {
  const tracks = [
    { key: "video", clips: [{ id: "v1", sceneId: "s1", startTime: 0 }, { id: "v2", sceneId: "s2", startTime: 10 }] },
    { key: "voiceover", clips: [{ id: "vo1", sceneId: "s1", startTime: 0.15 }, { id: "vo2", sceneId: "s2", startTime: 4.65 }, { id: "x", startTime: 2 }] },
  ];
  const out = anchorVoiceoverClips(tracks);
  assert.deepEqual(out[1].clips.map((c) => [c.id, c.startTime]), [["vo1", 0.15], ["vo2", 10.15], ["x", 2]]);
  assert.equal(out[0], tracks[0]);
});
