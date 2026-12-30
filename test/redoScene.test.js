// "Redo this scene": when the button shows, what it warns about, what a finished redo changes, and that nothing else moves wrongly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canRedo, redoWarnings, applyRedo, wasSaved, redoPriceText, markEditedStickClip } from "../src/utils/redoScene.js";

const url = (n) => `https://cdn/motion-templates/u/template_1798600000000_0a1b2c3d_${n}.mp4`;
const recipe = (say) => ({ v: 1, beat: { say, title: "T", things: [] }, look: "chalkboard", voice: "en-GB-Wavenet-A", language: "en-GB", sayings: [] });
const scene = (n, o = {}) => ({ id: `s${n}`, name: `Line ${n}`, narration: `Line ${n}.`, url: url(n), mediaUrl: url(n), voiceInVideoUrl: url(n), storyRecipe: recipe(`Line ${n}.`), duration: 4, trimStart: 0, trimEnd: 4, sourceDuration: 4, ...o });
const clip = (id, sceneId, startTime, o = {}) => ({ id, sceneId, startTime, duration: 4, trimStart: 0, trimEnd: 4, sourceDuration: 4, speed: 1, src: "old", ...o });
const tracks = (video, more = {}) => ["video", "broll", "fx", "avatar", "voiceover", "music", "sfx"].map((key) => ({ key, clips: key === "video" ? video : more[key] || [] }));
const three = () => tracks([clip("c1", "s1", 0), clip("c2", "s2", 4), clip("c3", "s3", 8)]);
const result = { url: url(9), thumbnailUrl: "https://cdn/9.jpg", seconds: 6, title: "New title", say: "A longer new line.", voiceInVideo: true, recipe: recipe("A longer new line.") };

test("the button shows on a stick man scene only once its narration no longer matches its clip", () => {
  assert.equal(canRedo(scene(1)), false);
  assert.equal(canRedo(scene(1, { narration: "Something else." })), true);
  assert.equal(canRedo(scene(1, { narration: "  Line 1.  " })), false, "spaces alone are not an edit");
  assert.equal(canRedo(scene(1, { narration: "" })), false);
  assert.equal(canRedo({ url: "https://cdn/holiday.mp4", narration: "x", voiceoverStale: true }), false);
});
test("a reel made before recipes shows it once the narration has been typed in", () => {
  const old = scene(1, { storyRecipe: undefined });
  assert.equal(canRedo(old), false);
  assert.equal(canRedo({ ...old, voiceoverStale: true }), true);
});
test("typing on an older clip marks it as already speaking, so saving adds no second voice", () => {
  const old = scene(1, { storyRecipe: undefined, voiceInVideoUrl: undefined, narration: "" });
  assert.equal(markEditedStickClip(old).voiceInVideoUrl, url(1));
  assert.deepEqual(markEditedStickClip(scene(1)), scene(1));
  assert.equal(markEditedStickClip({ url: "https://cdn/holiday.mp4" }).voiceInVideoUrl, undefined);
});
test("it warns about a separate voiceover, and about a trimmed, split or sped-up clip", () => {
  assert.deepEqual(redoWarnings(scene(2), three()), []);
  assert.match(redoWarnings(scene(2, { voiceoverUrl: "v.mp3" }), three())[0], /voiceover will be removed/);
  assert.match(redoWarnings(scene(2), tracks([clip("c2", "s2", 0)], { voiceover: [clip("v", "s2", 0)] }))[0], /voiceover will be removed/);
  for (const video of [[clip("c2", "s2", 0, { trimEnd: 3 })], [clip("c2", "s2", 0, { trimStart: 1 })], [clip("c2", "s2", 0, { speed: 2 })], [clip("a", "s2", 0, { trimEnd: 2 }), clip("b", "s2", 2, { trimStart: 2 })]]) {
    assert.match(redoWarnings(scene(2), tracks(video))[0], /reset/);
  }
});
test("the new clip, voice, length and recipe go in, and later scenes move to fit", () => {
  const out = applyRedo([scene(1), scene(2, { narration: "A longer new line." }), scene(3)], three(), "s2", result, "A longer new line.");
  const s = out.scenes[1];
  assert.deepEqual([s.url, s.mediaUrl, s.voiceInVideoUrl, s.duration, s.trimStart, s.trimEnd, s.sourceDuration, s.name, s.narration], [url(9), url(9), url(9), 6, 0, 6, 6, "New title", "A longer new line."]);
  assert.deepEqual(s.storyRecipe, result.recipe);
  assert.equal(canRedo(s), false, "nothing left to redo");
  const video = out.tracks.find((t) => t.key === "video").clips;
  assert.deepEqual(video.map((c) => [c.id, c.startTime, c.trimEnd, c.src === url(9)]), [["c1", 0, 4, false], ["c2", 4, 6, true], ["c3", 10, 4, false]]);
  assert.deepEqual([out.scenes[0], out.scenes[2]], [scene(1), scene(3)], "the other scenes are untouched");
});
test("sounds and overlays on later scenes move with them; earlier ones and the music stay", () => {
  const more = { sfx: [clip("x0", null, 1, { duration: 1 }), clip("x1", null, 9, { duration: 1 })], music: [clip("m", null, 0, { duration: 12 })], voiceover: [clip("v3", "s3", 8.15)] };
  const out = applyRedo([scene(1), scene(2), scene(3)], tracks(three()[0].clips, more), "s2", result, "Line 2.");
  const at = (key) => out.tracks.find((t) => t.key === key).clips.map((c) => c.startTime);
  assert.deepEqual([at("sfx"), at("music"), at("voiceover")], [[1, 11], [0], [10.15]]);
});
test("a split, sped-up clip with its own voiceover becomes one plain clip with no extra voice", () => {
  const video = [clip("a", "s2", 0, { trimEnd: 2 }), clip("b", "s2", 2, { trimStart: 2, speed: 2 }), clip("c3", "s3", 3)];
  const out = applyRedo([scene(2, { voiceoverUrl: "v.mp3", voiceover: "v.mp3", sourceAudioMuted: true, autoMutedForVoiceover: true, upscaledMediaUrl: "u" }), scene(3)], tracks(video, { voiceover: [clip("v", "s2", 0.15)] }), "s2", result, "Line 2.");
  const v = out.tracks.find((t) => t.key === "video").clips;
  assert.deepEqual(v.map((c) => [c.id, c.startTime, c.trimStart, c.trimEnd, c.speed]), [["a", 0, 0, 6, 1], ["c3", 6, 0, 4, 1]]);
  assert.deepEqual(out.tracks.find((t) => t.key === "voiceover").clips, []);
  const s = out.scenes[0];
  assert.deepEqual([s.voiceoverUrl, s.voiceoverRemoved, s.sourceAudioMuted, s.upscaledMediaUrl], [null, true, false, null]);
});
test("a scene the user muted themselves stays muted", () => {
  const out = applyRedo([scene(2, { sourceAudioMuted: true })], tracks([clip("c2", "s2", 0)]), "s2", result, "Line 2.");
  assert.equal(out.scenes[0].sourceAudioMuted, true);
});
test("words typed while it was rendering are kept", () => {
  const out = applyRedo([scene(2, { narration: "Typed during the wait." })], tracks([clip("c2", "s2", 0)]), "s2", result, "A longer new line.");
  assert.equal(out.scenes[0].narration, "Typed during the wait.");
});
test("nothing changes if the scene is gone or its clip was replaced meanwhile", () => {
  assert.equal(applyRedo([scene(1)], three(), "s2", result, "x", url(2)), null);
  assert.equal(applyRedo([scene(2, { url: "https://cdn/other.mp4", mediaUrl: "https://cdn/other.mp4" })], three(), "s2", result, "x", url(2)), null);
});
test("the last save has to hold this line before anything is charged", () => {
  const body = JSON.stringify({ scenes: [{ id: "s2", narration: "New words." }] });
  assert.equal(wasSaved(body, { id: "s2", narration: "New words." }), true);
  assert.equal(wasSaved(body, { id: "s2", narration: "Newer words." }), false);
  assert.equal(wasSaved(null, { id: "s2", narration: "New words." }), false);
});
test("the price is said before confirming", () => {
  const info = { prices: { keep: 1, new: 2 }, free: false };
  assert.deepEqual(redoPriceText(info, "keep"), { credits: 1, button: "Redo for 1 credit" });
  assert.deepEqual(redoPriceText(info, "new"), { credits: 2, button: "Redo for 2 credits" });
  assert.deepEqual(redoPriceText({ ...info, free: true }, "new"), { credits: 0, button: "Redo (free)" });
});

test("a timeline clip keeps its short label, unless it was named after the scene", () => {
  const out = applyRedo([scene(2, { label: "Line 2" })], tracks([clip("c2", "s2", 0, { label: "S2" })]), "s2", result, "Line 2.");
  assert.equal(out.tracks.find((t) => t.key === "video").clips[0].label, "S2");
  const named = applyRedo([scene(2, { label: "Line 2" })], tracks([clip("c2", "s2", 0, { label: "Line 2" })]), "s2", result, "Line 2.");
  assert.equal(named.tracks.find((t) => t.key === "video").clips[0].label, "New title");
});
