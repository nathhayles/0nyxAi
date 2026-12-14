// Run with: npm test
// A user's own voice recording as a scene's voice-over: upload it in the Voice Over panel, or drop a recording
// from the Library / SFX uploads onto the voice-over track over a scene. It lands on the scene exactly as a
// generated voice does (same fields, lip-sync reset, scene length fitted to the voice).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { checkOwnRecording, ownRecordingChanges, OWN_RECORDING_MAX_SECONDS, OWN_RECORDING_MAX_BYTES } from "../src/utils/ownRecording.js";
import { isDropAllowed, resolveTimelineDrop } from "../src/utils/timelineDrop.js";
import { timelineReducer, importFromScenes } from "../src/reducers/timelineReducer.js";

test("what can be used: audio, a sane size, a length the export accepts", () => {
  assert.equal(checkOwnRecording({ type: "audio/mpeg", name: "me.mp3", size: 2e6, duration: 12 }), null);
  assert.equal(checkOwnRecording({ type: "", name: "take1.m4a", size: 2e6, duration: 12 }), null, "type by extension when the browser gives none");
  assert.match(checkOwnRecording({ type: "video/mp4", name: "clip.mp4", size: 1e6, duration: 5 }), /audio/i);
  assert.match(checkOwnRecording({ type: "image/png", name: "a.png", size: 1e3, duration: 1 }), /audio/i);
  assert.match(checkOwnRecording({ type: "audio/wav", name: "big.wav", size: OWN_RECORDING_MAX_BYTES + 1, duration: 30 }), /MB/);
  assert.match(checkOwnRecording({ type: "audio/mpeg", name: "long.mp3", size: 1e6, duration: OWN_RECORDING_MAX_SECONDS + 1 }), /minutes/);
  assert.match(checkOwnRecording({ type: "audio/mpeg", name: "x.mp3", size: 1e6, duration: 0 }), /read/i, "unreadable length");
  assert.match(checkOwnRecording({ type: "audio/mpeg", name: "x.mp3", size: 0, duration: 4 }), /empty/i);
});

test("the scene gets the recording the way a generated voice is applied", () => {
  const scene = { id: "s1", narration: "Hello there", duration: 8, mediaType: "video", sourceDuration: 8, voiceoverUrl: "old.mp3", lipSynced: false, word_timestamps: [{ word: "Hello", start: 0, end: 0.4 }] };
  const c = ownRecordingChanges(scene, { url: "https://r2/own.mp3", duration: 5.2, name: "my take.mp3" });
  assert.equal(c.voiceoverUrl, "https://r2/own.mp3"); assert.equal(c.voiceover, "https://r2/own.mp3");
  assert.equal(c.voiceoverDuration, 5.2);
  assert.equal(c.voiceoverStale, false);
  assert.equal(c.voiceoverSourceText, "Hello there");
  assert.equal(c.voiceoverProvider, "upload"); assert.equal(c.voiceoverVoiceName, "my take.mp3");
  assert.equal(c.voiceoverVoice, null);
  assert.equal(c.lipSynced, false);
  assert.equal(c.word_timestamps, null, "the old voice's word timings no longer fit");
  assert.equal(c.voiceoverSegments, null);
  assert.equal(c.duration, 8, "a video longer than the voice keeps its length");
  assert.equal(ownRecordingChanges({ ...scene, duration: 4, sourceDuration: 4 }, { url: "u", duration: 5.2, name: "n" }).duration, 5.5, "otherwise voice + 0.3 s");
  assert.equal(ownRecordingChanges({ ...scene, mediaType: "image" }, { url: "u", duration: 5.2, name: "n" }).duration, 5.5, "a still is voice + 0.3 s");
});

test("a lip-synced scene is unlocked (the new voice no longer matches the baked-in audio)", () => {
  const c = ownRecordingChanges({ id: "s", lipSynced: true, narration: "", mediaType: "video", duration: 5 }, { url: "u2", duration: 3, name: "n" });
  assert.equal(c.lipSynced, false);
  assert.equal(c.voiceoverChangedAfterLipSync, true);
  assert.equal(c.sourceAudioMuted, true);
});

test("on the timeline: a voice-over clip in the scene's block, as long as the recording", () => {
  const st = importFromScenes([{ id: "s1", mediaUrl: "v.mp4", mediaType: "video", duration: 6 }]);
  assert.equal(st.tracks.find((t) => t.key === "voiceover").clips.length, 0);
  const withVo = importFromScenes([{ id: "s1", mediaUrl: "v.mp4", mediaType: "video", duration: 6, ...ownRecordingChanges({ id: "s1", mediaType: "video", duration: 6, narration: "" }, { url: "own.mp3", duration: 4, name: "n" }) }]);
  const vo = withVo.tracks.find((t) => t.key === "voiceover").clips[0];
  assert.equal(vo.src, "own.mp3");
  assert.ok(Math.abs((vo.trimEnd - vo.trimStart) - 4) < 1e-9);
  assert.ok(vo.startTime >= 0 && vo.startTime + 4 <= withVo.tracks.find((t) => t.key === "video").clips[0].trimEnd + 0.01, "inside its scene");
  assert.ok(timelineReducer);
});

test("the voice-over track takes audio dropped over a scene, nothing else", () => {
  const clip = (id, s, len, x = {}) => ({ id, startTime: s, trimStart: 0, trimEnd: len, duration: len, ...x });
  const videoTrack = { key: "video", clips: [clip("c1", 0, 5, { sceneId: "s1" }), clip("c2", 5, 5, { sceneId: "s2" })] };
  const voTrack = { key: "voiceover", clips: [clip("v1", 0.15, 4, { sceneId: "s1" })] };
  const audio = { url: "/a.mp3", type: "audio", duration: 3 }, video = { url: "/v.mp4", type: "video", duration: 3 };
  assert.equal(isDropAllowed("voiceover", audio), true);
  assert.equal(isDropAllowed("voiceover", video), false);
  assert.deepEqual(resolveTimelineDrop(voTrack, audio, { cursorTime: 6.5, time: 6, videoTrack }), { action: "set-voiceover", clip: videoTrack.clips[1] });
  assert.deepEqual(resolveTimelineDrop(voTrack, audio, { cursorTime: 12, time: 12, videoTrack }), { action: "reject" }, "past the last scene: no scene to give it to");
  assert.deepEqual(resolveTimelineDrop(voTrack, audio, { cursorTime: 1, time: 1 }), { action: "reject" }, "no scene track given: rejected");
  assert.deepEqual(resolveTimelineDrop(voTrack, video, { cursorTime: 1, time: 1, videoTrack }), { action: "reject" });
});

test("the panel and the timeline both use it", () => {
  const panel = fs.readFileSync(new URL("../src/components/VoiceOverPanel.jsx", import.meta.url), "utf8");
  const seq = fs.readFileSync(new URL("../src/components/SequencerPanel.jsx", import.meta.url), "utf8");
  const ed = fs.readFileSync(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
  assert.match(panel, /Use my own recording/);
  assert.match(panel, /applyOwnRecording\(/);
  assert.match(panel, /uploadOwnRecording\(/);
  const net = fs.readFileSync(new URL("../src/utils/ownRecordingNet.js", import.meta.url), "utf8");
  assert.match(net, /append\("assetType", "voice"\)/, "filed as a voice recording, not an SFX or music upload");
  assert.match(seq, /set-voiceover/);
  assert.match(seq, /onSetVoiceover/);
  assert.match(ed, /onSetVoiceover=\{/);
});

import { applyOwnRecording } from "../src/utils/ownRecording.js";

test("applying: the scene changes at once, word timings follow, and a changed scene is not overwritten", async () => {
  let scenes = [{ id: "a", narration: "Hello world", duration: 5, mediaType: "image" }, { id: "b", narration: "" }];
  const setScenes = (fn) => { scenes = fn(scenes); };
  let saved = 0;
  await applyOwnRecording({ scene: scenes[0], url: "own.mp3", duration: 2, name: "take", setScenes, onSave: () => saved++, fetchWords: async (url, text) => { assert.equal(url, "own.mp3"); assert.equal(text, "Hello world"); return [{ word: "Hello", start: 0, end: 0.5 }]; } });
  assert.equal(scenes[0].voiceoverUrl, "own.mp3");
  assert.deepEqual(scenes[0].word_timestamps, [{ word: "Hello", start: 0, end: 0.5 }]);
  assert.equal(scenes[1].voiceoverUrl, undefined, "other scenes untouched");
  assert.equal(saved, 1);
  // the user swaps the recording while the timings are still coming
  scenes = [{ id: "a", narration: "Hi", duration: 5, mediaType: "image" }];
  await applyOwnRecording({ scene: scenes[0], url: "one.mp3", duration: 2, name: "n", setScenes, fetchWords: async () => { scenes = scenes.map((s) => ({ ...s, voiceoverUrl: "two.mp3" })); return [{ word: "Hi", start: 0, end: 1 }]; } });
  assert.equal(scenes[0].word_timestamps, null, "the slow timings for the old recording were not applied to the new one");
  // no narration: no timing request; a failing request: still applied
  let asked = 0;
  scenes = [{ id: "c", narration: "", duration: 5 }];
  await applyOwnRecording({ scene: scenes[0], url: "x.mp3", duration: 2, name: "n", setScenes, fetchWords: async () => { asked++; return []; } });
  assert.equal(asked, 0);
  scenes = [{ id: "d", narration: "Hey", duration: 5 }];
  await applyOwnRecording({ scene: scenes[0], url: "y.mp3", duration: 2, name: "n", setScenes, fetchWords: async () => { throw new Error("boom"); } });
  assert.equal(scenes[0].voiceoverUrl, "y.mp3");
});
