// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { isDropAllowed, resolveTimelineDrop, sceneClipAt } from "../src/utils/timelineDrop.js";

const clip = (id, startTime, len, extra = {}) => ({ id, startTime, trimStart: 0, trimEnd: len, duration: len, ...extra });
const videoTrack = { key: "video", clips: [clip("c1", 0, 5, { sceneId: "s1" }), clip("c2", 5, 5, { sceneId: "s2" })] };
const musicTrack = { key: "music", clips: [clip("m1", 0, 10)] };
const sfxTrack = { key: "sfx", clips: [clip("x1", 2, 1)] };
const brollTrack = { key: "broll", clips: [clip("b1", 0, 4)] };
const video = { url: "/v.mp4", type: "video", mediaType: "video", duration: 5 };
const image = { url: "/i.png", type: "image", mediaType: "image", duration: 5 };
const audio = { url: "/a.mp3", type: "audio", mediaType: "audio", duration: 3 };

test("which tracks take which kind (unchanged rules)", () => {
  assert.equal(isDropAllowed("video", video), true);
  assert.equal(isDropAllowed("video", image), true);
  assert.equal(isDropAllowed("video", audio), false);
  assert.equal(isDropAllowed("music", audio), true);
  assert.equal(isDropAllowed("sfx", audio), true);
  assert.equal(isDropAllowed("music", video), false);
  assert.equal(isDropAllowed("voiceover", audio), true, "a user's own recording (over a scene)");
  assert.equal(isDropAllowed("voiceover", video), false);
  assert.equal(isDropAllowed("stem-drums", audio), true);
});

test("video or image dropped on a scene replaces that scene's media (was: rejected as overlap)", () => {
  assert.deepEqual(resolveTimelineDrop(videoTrack, video, { cursorTime: 1, time: 0 }), { action: "replace-scene", clip: videoTrack.clips[0] });
  assert.deepEqual(resolveTimelineDrop(videoTrack, image, { cursorTime: 7.2, time: 5 }), { action: "replace-scene", clip: videoTrack.clips[1] });
});

test("the scene is picked by the cursor, not the snapped start", () => {
  // cursor inside scene 2, snapped clip start pulled back to 0
  assert.equal(resolveTimelineDrop(videoTrack, video, { cursorTime: 5.1, time: 0 }).clip.sceneId, "s2");
});

test("video track past the last scene: a new clip, as before", () => {
  assert.deepEqual(resolveTimelineDrop(videoTrack, video, { cursorTime: 12, time: 12 }), { action: "add", time: 12 });
});

test("audio on the music track becomes the reel's music, even over the existing track", () => {
  assert.deepEqual(resolveTimelineDrop(musicTrack, audio, { cursorTime: 3, time: 3 }), { action: "replace-music" });
  assert.deepEqual(resolveTimelineDrop({ key: "music", clips: [] }, audio, { cursorTime: 0, time: 0 }), { action: "replace-music" });
});

test("sfx and b-roll: added in free space, rejected on top of another clip", () => {
  assert.deepEqual(resolveTimelineDrop(sfxTrack, audio, { cursorTime: 5, time: 5 }), { action: "add", time: 5 });
  assert.deepEqual(resolveTimelineDrop(sfxTrack, audio, { cursorTime: 1, time: 1 }), { action: "reject" });
  assert.deepEqual(resolveTimelineDrop(brollTrack, image, { cursorTime: 6, time: 6 }), { action: "add", time: 6 });
  assert.deepEqual(resolveTimelineDrop(brollTrack, video, { cursorTime: 2, time: 2 }), { action: "reject" });
});

test("wrong kind, or audio on the voiceover track with no scene under it: rejected", () => {
  assert.deepEqual(resolveTimelineDrop(videoTrack, audio, { cursorTime: 1, time: 1 }), { action: "reject" });
  assert.deepEqual(resolveTimelineDrop({ key: "voiceover", clips: [] }, audio, { cursorTime: 1, time: 1 }), { action: "reject" });
});

test("sceneClipAt ignores clips without a scene and the end boundary", () => {
  assert.equal(sceneClipAt({ clips: [clip("free", 0, 5)] }, 1), null);
  assert.equal(sceneClipAt(videoTrack, 10), null);
  assert.equal(sceneClipAt(videoTrack, 5).id, "c2");
});
