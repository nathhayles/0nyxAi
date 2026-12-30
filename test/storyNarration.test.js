// A stick man scene shows its line in Narration, while its clip already says it: no second voice, no second captions.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sceneFields, sceneClip } from "../src/utils/storyReel.js";
import { clipSpeaks, voiceoverReplacedChanges, mediaReplacedChanges, voiceIsInVideo, scenesToVoice } from "../src/utils/lipSyncState.js";

const job = (voiceInVideo) => ({ scenes: [{ url: "https://m.test/1.mp4", seconds: 3, title: "Rain", say: "비가 옵니다.", voiceInVideo }] });
const scene = () => ({ id: "s1", ...sceneFields(job(true))[0] });

test("a new scene has the line as its narration, the title as its name, and no captions", () => {
  const s = scene();
  assert.deepEqual([s.narration, s.name, s.label, s.voiceInVideoUrl, s.captionsEnabled], ["비가 옵니다.", "Rain", "Rain", "https://m.test/1.mp4", false]);
  assert.equal(s.voiceoverUrl, undefined);
});
test("its timeline clip carries the narration with captions off, so an export before any reload draws none", () => {
  const clip = sceneClip(scene(), 6);
  assert.deepEqual([clip.narration, clip.captionsEnabled, clip.startTime, clip.sceneId], ["비가 옵니다.", false, 6, "s1"]);
});
test("an older server, which would voice the narration, gets an empty one", () => {
  const [s] = sceneFields(job(undefined));
  assert.deepEqual([s.narration, s.name, s.voiceInVideoUrl], ["", "Rain", undefined]);
});
test("Apply to all leaves out scenes whose clip already speaks", () => {
  const scenes = [{ narration: "Hello" }, scene(), { narration: "" }];
  assert.deepEqual(scenesToVoice(scenes).map((x) => x.index), [0]);
});
test("a voice the user applies on purpose mutes the clip's own, once", () => {
  const s = scene();
  const changes = voiceoverReplacedChanges(s, "https://m.test/vo.mp3");
  assert.deepEqual([changes.sourceAudioMuted, changes.autoMutedForVoiceover, changes.voiceoverChangedAfterLipSync], [true, true, undefined]);
  const again = voiceoverReplacedChanges({ ...s, ...changes, voiceoverUrl: "https://m.test/vo.mp3" }, "https://m.test/vo2.mp3");
  assert.equal(again.autoMutedForVoiceover, undefined, "our own mute is still remembered");
  assert.equal(voiceIsInVideo({ ...s, ...changes }), false, "so the applied voice plays");
});
test("replacing the clip lifts the mark and our mute", () => {
  const muted = { ...scene(), sourceAudioMuted: true, autoMutedForVoiceover: true };
  assert.equal(clipSpeaks({ ...muted, url: "https://m.test/new.mp4", mediaUrl: "https://m.test/new.mp4" }), false);
  assert.equal(mediaReplacedChanges(muted, "https://m.test/new.mp4").sourceAudioMuted, false);
});
