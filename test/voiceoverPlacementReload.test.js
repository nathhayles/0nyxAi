import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { mergeVoiceoverSettings } from "../src/utils/timelineReload.js";
import { anchorVoiceoverClips, VOICEOVER_OFFSET } from "../src/utils/sceneAutoFit.js";

// A moved or trimmed voiceover used to snap back on reload: the track is rebuilt from the scenes and every clip is
// re-anchored to its scene start. Now the saved clip's TRIM and its PLACEMENT (as an offset from its scene's start, so
// moving the scene still carries it) come back too, for the same scene and the same audio file.
const vo = (id, sceneId, src, extra = {}) => ({ id, sceneId, src, trackKey: "voiceover", type: "audio", startTime: 0.15, duration: 3, trimStart: 0, trimEnd: 3, volume: 100, volumePoints: null, fadeIn: 0, fadeOut: 0, muted: false, ...extra });
const vid = (sceneId, startTime) => ({ id: "v" + sceneId, sceneId, trackKey: "video", startTime });
const track = (clips) => ({ key: "voiceover", clips });
const videoTrack = (clips) => ({ key: "video", clips });

describe("voiceover trim survives a reload", () => {
  test("a head trim and a tail trim on the saved clip come back, for the same scene and file", () => {
    const out = mergeVoiceoverSettings(track([vo("n", "s1", "a.mp3")]), track([vo("o", "s1", "a.mp3", { trimStart: 0.5, trimEnd: 2.5 })]));
    assert.equal(out.clips[0].trimStart, 0.5);
    assert.equal(out.clips[0].trimEnd, 2.5);
    assert.equal(out.clips[0].duration, 3, "the file's length is the rebuilt clip's");
  });
  test("an untrimmed saved clip does not pin a stale length: the rebuilt (scene) length stands", () => {
    const rebuilt = track([vo("n", "s1", "a.mp3", { duration: 4, trimEnd: 4 })]);
    const saved = track([vo("o", "s1", "a.mp3", { duration: 3, trimEnd: 3 })]);
    assert.equal(mergeVoiceoverSettings(rebuilt, saved).clips[0].trimEnd, 4);
  });
  test("a saved trim past the end of the file is clamped to it", () => {
    const rebuilt = track([vo("n", "s1", "a.mp3", { duration: 2, trimEnd: 2 })]);
    const saved = track([vo("o", "s1", "a.mp3", { duration: 5, trimStart: 1, trimEnd: 4 })]);
    const c = mergeVoiceoverSettings(rebuilt, saved).clips[0];
    assert.ok(c.trimStart >= 0 && c.trimEnd <= 2 && c.trimEnd > c.trimStart, `${c.trimStart}-${c.trimEnd}`);
  });
  test("a regenerated voiceover (different file) is not trimmed by the old clip's trim", () => {
    const c = mergeVoiceoverSettings(track([vo("n", "s1", "NEW.mp3")]), track([vo("o", "s1", "old.mp3", { trimStart: 1, trimEnd: 2 })])).clips[0];
    assert.equal(c.trimStart, 0); assert.equal(c.trimEnd, 3);
  });
});

describe("a moved voiceover stays where the user put it", () => {
  const savedVideo = videoTrack([vid("s1", 0), vid("s2", 5)]);
  test("merge tells the anchor where: an offset from the saved scene start, only when the clip was moved", () => {
    const rebuilt = track([vo("n1", "s1", "a.mp3"), vo("n2", "s2", "b.mp3")]);
    const saved = track([vo("o1", "s1", "a.mp3", { startTime: 1.5 }), vo("o2", "s2", "b.mp3", { startTime: 5 + VOICEOVER_OFFSET })]);
    const out = mergeVoiceoverSettings(rebuilt, saved, savedVideo);
    assert.equal(out.clips[0].placedOffset, 1.5);
    assert.equal(out.clips[1].placedOffset, undefined, "a clip left at its default spot is not pinned");
  });
  test("the anchor puts a moved clip at its scene's CURRENT start + the saved offset, and drops the marker", () => {
    const merged = [videoTrack([vid("s1", 2)]), track([vo("n1", "s1", "a.mp3", { startTime: 0.15, placedOffset: 1.5 })])];
    const clip = anchorVoiceoverClips(merged)[1].clips[0];
    assert.equal(clip.startTime, 3.5);
    assert.equal("placedOffset" in clip, false);
  });
  test("an unmoved clip is anchored exactly as before (scene start + VOICEOVER_OFFSET)", () => {
    const clip = anchorVoiceoverClips([videoTrack([vid("s1", 4)]), track([vo("n1", "s1", "a.mp3")])])[1].clips[0];
    assert.equal(clip.startTime, 4 + VOICEOVER_OFFSET);
  });
  test("an offset before the scene start never puts the clip before 0", () => {
    const clip = anchorVoiceoverClips([videoTrack([vid("s1", 0)]), track([vo("n1", "s1", "a.mp3", { placedOffset: -2 })])])[1].clips[0];
    assert.equal(clip.startTime, 0);
  });
  test("a regenerated voiceover (different file) goes back to the default spot", () => {
    const out = mergeVoiceoverSettings(track([vo("n", "s1", "NEW.mp3")]), track([vo("o", "s1", "old.mp3", { startTime: 2 })]), savedVideo);
    assert.equal(out.clips[0].placedOffset, undefined);
  });
  test("without a saved video track nothing is pinned (and nothing throws)", () => {
    const out = mergeVoiceoverSettings(track([vo("n", "s1", "a.mp3")]), track([vo("o", "s1", "a.mp3", { startTime: 2 })]));
    assert.equal(out.clips[0].placedOffset, undefined);
  });
  test("the editor passes the saved video track to the merge", async () => {
    const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.match(src, /mergeVoiceoverSettings\(base\.tracks\.find\(bt => bt\.key === st\.key\) \?\? st, st, savedVideoTrack\)/);
  });
});
