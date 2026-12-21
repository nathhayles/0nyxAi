// Run with: node --test test/mediaReplacedLipSync.test.js
//
// A lip-synced scene's voice lives in its video's own audio, so the export and the preview skip the scene's separate voiceover. If the
// scene's media is then REPLACED (Apply, or a drop on the timeline), the new footage has no such voice: the flag has to be cleared or the
// scene plays with no narration at all.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mediaReplacedChanges, voiceIsInVideo } from "../src/utils/lipSyncState.js";

const synced = { id: 3, mediaUrl: "https://m.test/lipsynced.mp4", lipSynced: true, voiceoverUrl: "https://m.test/vo.mp3", lipSyncJobId: "j1", lipSyncSourceUrl: "https://m.test/src.mp4", preLipSyncMediaUrl: "https://m.test/src.mp4", needsBleedFade: true };

test("replacing a lip-synced scene's media clears the flag so the voiceover plays again", () => {
  const changes = mediaReplacedChanges(synced, "https://m.test/new.mp4");
  assert.equal(changes.lipSynced, false);
  assert.equal(voiceIsInVideo({ ...synced, ...changes }), false, "the voiceover is no longer assumed to be in the video");
  assert.equal(changes.lipSyncJobId, null, "a lip-sync job for the old video is dropped");
  assert.equal(changes.lipSyncSourceUrl, null);
  assert.equal(changes.needsBleedFade, false);
});

test("the voiceover itself is left alone", () => {
  const changes = mediaReplacedChanges(synced, "https://m.test/new.mp4");
  assert.ok(!("voiceoverUrl" in changes));
});

test("a scene that was not lip-synced needs no change", () => {
  assert.deepEqual(mediaReplacedChanges({ id: 1, mediaUrl: "https://m.test/a.mp4", voiceoverUrl: "https://m.test/vo.mp3" }, "https://m.test/b.mp4"), {});
});

test("the same media applied again changes nothing", () => {
  assert.deepEqual(mediaReplacedChanges(synced, synced.mediaUrl), {});
});

test("no scene or no new url: no change", () => {
  assert.deepEqual(mediaReplacedChanges(null, "https://m.test/b.mp4"), {});
  assert.deepEqual(mediaReplacedChanges(synced, ""), {});
});
