import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { mergeVoiceoverSettings } from "../src/utils/timelineReload.js";

const vo = (id, sceneId, src, extra = {}) => ({ id, sceneId, src, trackKey: "voiceover", type: "audio", startTime: 0.15, duration: 3, trimStart: 0, trimEnd: 3, volume: 100, volumePoints: null, fadeIn: 0, fadeOut: 0, muted: false, ...extra });
const track = (clips) => ({ key: "voiceover", clips });

describe("voiceover settings survive a reload", () => {
  test("volume, volume points, fades and mute from the saved clip go onto the rebuilt clip of the same scene and file", () => {
    const rebuilt = track([vo("new1", "s1", "a.mp3"), vo("new2", "s2", "b.mp3")]);
    const saved = track([vo("old1", "s1", "a.mp3", { volume: 60, volumePoints: [{ t: 0, v: 100 }, { t: 2, v: 10 }], fadeIn: 1, fadeOut: 2, muted: true }), vo("old2", "s2", "b.mp3")]);
    const out = mergeVoiceoverSettings(rebuilt, saved);
    const c1 = out.clips[0];
    assert.equal(c1.id, "new1", "the rebuilt clip is kept (ids, positions, lengths come from the scenes)");
    assert.equal(c1.volume, 60);
    assert.deepEqual(c1.volumePoints, [{ t: 0, v: 100 }, { t: 2, v: 10 }]);
    assert.equal(c1.fadeIn, 1); assert.equal(c1.fadeOut, 2); assert.equal(c1.muted, true);
    assert.equal(out.clips[1].volume, 100);
  });
  test("the rebuilt clip's id and position stay (position is restored later, by the anchor, from placedOffset; trim is in voiceoverPlacementReload.test.js)", () => {
    const rebuilt = track([vo("n", "s1", "a.mp3", { startTime: 0.15, trimEnd: 3 })]);
    const saved = track([vo("o", "s1", "a.mp3", { startTime: 4, volume: 50 })]);
    const c = mergeVoiceoverSettings(rebuilt, saved).clips[0];
    assert.equal(c.id, "n"); assert.equal(c.startTime, 0.15);
    assert.equal(c.volume, 50);
  });
  test("a regenerated voiceover (a different file) starts fresh: old points would not fit the new length", () => {
    const rebuilt = track([vo("n", "s1", "NEW.mp3")]);
    const saved = track([vo("o", "s1", "old.mp3", { volume: 20, volumePoints: [{ t: 0, v: 1 }, { t: 2, v: 2 }], muted: true })]);
    const c = mergeVoiceoverSettings(rebuilt, saved).clips[0];
    assert.equal(c.volume, 100); assert.equal(c.volumePoints, null); assert.equal(c.muted, false);
  });
  test("a saved clip that no longer has a scene is NOT brought back, and a new scene's clip is not touched", () => {
    const rebuilt = track([vo("n1", "s1", "a.mp3"), vo("n3", "s3", "c.mp3")]);
    const saved = track([vo("o1", "s1", "a.mp3", { volume: 10 }), vo("o2", "s2", "gone.mp3", { volume: 10 })]);
    const out = mergeVoiceoverSettings(rebuilt, saved);
    assert.deepEqual(out.clips.map((c) => c.id), ["n1", "n3"]);
    assert.equal(out.clips[1].volume, 100);
  });
  test("scene ids compare as text (1 and '1' are the same scene)", () => {
    const out = mergeVoiceoverSettings(track([vo("n", 1, "a.mp3")]), track([vo("o", "1", "a.mp3", { volume: 33 })]));
    assert.equal(out.clips[0].volume, 33);
  });
  test("a missing or odd saved track changes nothing; inputs are not mutated", () => {
    const rebuilt = track([vo("n", "s1", "a.mp3")]);
    const before = JSON.stringify(rebuilt);
    assert.deepEqual(mergeVoiceoverSettings(rebuilt, undefined), rebuilt);
    assert.deepEqual(mergeVoiceoverSettings(rebuilt, { key: "voiceover" }), rebuilt);
    assert.deepEqual(mergeVoiceoverSettings(rebuilt, track([null, {}])), rebuilt);
    mergeVoiceoverSettings(rebuilt, track([vo("o", "s1", "a.mp3", { volume: 1 })]));
    assert.equal(JSON.stringify(rebuilt), before);
  });
  test("two clips on one scene are matched in order, not collapsed", () => {
    const rebuilt = track([vo("n1", "s1", "a.mp3"), vo("n2", "s1", "a.mp3")]);
    const saved = track([vo("o1", "s1", "a.mp3", { volume: 11 }), vo("o2", "s1", "a.mp3", { volume: 22 })]);
    assert.deepEqual(mergeVoiceoverSettings(rebuilt, saved).clips.map((c) => c.volume), [11, 22]);
  });
  test("the editor's reload uses it for the voiceover track", async () => {
    const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.match(src, /mergeVoiceoverSettings\(base\.tracks\.find\(bt => bt\.key === st\.key\) \?\? st, st, savedVideoTrack\)/);
  });
});
