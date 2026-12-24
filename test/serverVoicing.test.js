// Run with: npm test
// After a save the editor takes back what the server did (voices made or re-used, the grown block), only where nothing was
// edited in the meantime, so its next save does not undo it. Removing a voice marks the scene so it is never brought back.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mergeServerVoicing, sceneVoiceRemovedBy, removedVoiceFields } from "../src/utils/serverVoicing.js";
import { voiceoverReplacedChanges } from "../src/utils/lipSyncState.js";

const clip = (id, sceneId, startTime, trimEnd, extra = {}) => ({ id, sceneId, startTime, duration: trimEnd, trimStart: 0, trimEnd, ...extra });
const state = (scenes, video, voiceover = []) => ({ scenes, timeline: { tracks: [{ key: "video", clips: video }, { key: "voiceover", clips: voiceover }, { key: "music", clips: [] }] } });
const sent = () => state([{ id: "s1", narration: "Hello", duration: 5 }, { id: "s2", narration: "", duration: 5 }], [clip("a", "s1", 0, 5), clip("b", "s2", 5, 5)]);
const saved = () => state([{ id: "s1", narration: "Hello", duration: 9.3, voiceoverUrl: "u.mp3", voiceoverDuration: 9, voiceoverSourceText: "Hello" }, { id: "s2", narration: "", duration: 5 }], [clip("a", "s1", 0, 9.3), clip("b", "s2", 9.3, 5)]);

test("untouched since the save: the voice and the grown block are taken in, later clips follow", () => {
  const out = mergeServerVoicing({ ids: ["s1"], sent: sent(), current: sent(), saved: saved() });
  assert.equal(out.scenes[0].voiceoverUrl, "u.mp3"); assert.equal(out.scenes[0].duration, 9.3);
  assert.deepEqual(out.clipChanges, [{ clipId: "a", changes: { duration: 9.3, trimEnd: 9.3 } }, { clipId: "b", changes: { startTime: 9.3 } }]);
  assert.deepEqual(out.newVoiceClips, [{ sceneId: "s1", src: "u.mp3", duration: 9, startTime: 0.15 }], "and its voice clip appears");
});
test("what the user changed while the save was in flight is left alone", () => {
  const cur = sent(); cur.scenes[0].narration = "Hello there"; cur.timeline.tracks[0].clips[1].startTime = 6;
  const out = mergeServerVoicing({ ids: ["s1"], sent: sent(), current: cur, saved: saved() });
  assert.equal(out.scenes[0].voiceoverUrl, undefined, "new words: not this voice");
  assert.deepEqual(out.clipChanges.map((c) => c.clipId), ["a"], "b was moved by the user");
});
test("a removed voice is not taken back; nothing to do without ids", () => {
  const cur = sent(); cur.scenes[0].voiceoverRemoved = true;
  assert.equal(mergeServerVoicing({ ids: ["s1"], sent: sent(), current: cur, saved: saved() }).scenes[0].voiceoverUrl, undefined);
  const same = sent();
  const none = mergeServerVoicing({ ids: [], sent: sent(), current: same, saved: saved() });
  assert.equal(none.scenes, same.scenes); assert.deepEqual(none.clipChanges, []);
});
test("deleting a scene's last voice clip marks the voice removed; deleting one piece of a split voice does not", () => {
  const tracks = state([], [clip("a", "s1", 0, 5)], [clip("v1", "s1", 0, 2), clip("v2", "s1", 2, 2), clip("v3", "s2", 5, 2)]).timeline.tracks;
  assert.equal(sceneVoiceRemovedBy({ type: "DELETE_CLIP", clipId: "v3" }, tracks), "s2");
  assert.equal(sceneVoiceRemovedBy({ type: "DELETE_CLIP", clipId: "v1" }, tracks), null);
  assert.equal(sceneVoiceRemovedBy({ type: "DELETE_CLIP", clipId: "a" }, tracks), null, "a video clip");
  assert.equal(sceneVoiceRemovedBy({ type: "TRIM_CLIP", clipId: "v3" }, tracks), null);
  assert.equal(removedVoiceFields().voiceoverRemoved, true); assert.equal(removedVoiceFields().voiceoverUrl, null);
});
test("applying a new voice lifts the mark", () => {
  assert.equal(voiceoverReplacedChanges({ voiceoverRemoved: true }, "new.mp3").voiceoverRemoved, false);
  assert.equal("voiceoverRemoved" in voiceoverReplacedChanges({}, "new.mp3"), false);
});
test("the editor merges after a save and marks removal on delete", () => {
  const src = fs.readFileSync(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
  assert.match(src, /mergeServerVoicing\(/);
  assert.match(src, /sceneVoiceRemovedBy\(action, tracksRef\.current\)/);
});

test("the out-of-date mark is cleared only when the voice was made from the scene's current words", () => {
  const stale = () => { const s = sent(); s.scenes[0].voiceoverStale = true; return s; };
  const ok = mergeServerVoicing({ ids: ["s1"], sent: stale(), current: stale(), saved: saved() });
  assert.equal(ok.scenes[0].voiceoverStale, false, "made from these words");
  const other = saved(); other.scenes[0].voiceoverSourceText = "Different words"; other.scenes[0].voiceoverStale = true;
  const kept = mergeServerVoicing({ ids: ["s1"], sent: stale(), current: stale(), saved: other });
  assert.equal(kept.scenes[0].voiceoverUrl, "u.mp3");
  assert.equal(kept.scenes[0].voiceoverStale, true, "carried over, but made from different words");
  const unmarked = saved(); unmarked.scenes[0].voiceoverSourceText = "Different words";
  assert.equal(mergeServerVoicing({ ids: ["s1"], sent: sent(), current: sent(), saved: unmarked }).scenes[0].voiceoverStale, true);
});
