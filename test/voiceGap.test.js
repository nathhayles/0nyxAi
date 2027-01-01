// Run with: npm test
// Silence between voice-over blocks is 0.3 s on new reels (was ~1.5 s), and
// "Tighten gaps" brings existing reels to the same, without ever cutting a
// video that is longer than its voice.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { VOICE_SILENCE, sceneLengthForVoice, voiceFitDuration, planTightenGaps, isImageScene, sceneFootageLength, planLengthFromProbe } from "../src/utils/voiceGap.js";
import { importFromScenes } from "../src/reducers/timelineReducer.js";
import { VOICEOVER_OFFSET } from "../src/utils/sceneAutoFit.js";

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

test("the silence between two voices on a new reel is 0.3 s", () => {
  assert.equal(VOICE_SILENCE, 0.3);
  const st = importFromScenes([
    { id: "a", mediaUrl: "a.mp4", voiceoverUrl: "a.mp3", voiceoverDuration: 4 },
    { id: "b", mediaUrl: "b.mp4", voiceoverUrl: "b.mp3", voiceoverDuration: 6 },
  ]);
  const vo = st.tracks.find((t) => t.key === "voiceover").clips;
  const gap = vo[1].startTime - (vo[0].startTime + vo[0].duration);
  near(gap, 0.3, "gap between voice 1's end and voice 2's start");
});

test("scene length is the voice plus the 0.3 s of silence", () => {
  near(sceneLengthForVoice(4), 4.3, "4 s voice");
  near(sceneLengthForVoice(6.72), 7.02, "6.72 s voice");
  // the voice starts VOICEOVER_OFFSET in, so the tail is the rest of the silence
  near(VOICEOVER_OFFSET + (sceneLengthForVoice(4) - VOICEOVER_OFFSET - 4), 0.3 - 0, "offset + tail");
});

test("voiceFitDuration: a video longer than the voice keeps its full length, otherwise voice + 0.3", () => {
  near(voiceFitDuration({ voiceoverDuration: 4 }), 4.3, "no media length known");
  near(voiceFitDuration({ voiceoverDuration: 4, mediaDuration: 3 }), 4.3, "video shorter than the voice");
  near(voiceFitDuration({ voiceoverDuration: 4, mediaDuration: 10 }), 10, "video longer than the voice is not trimmed");
});

const scene = (o) => ({ sceneId: "s", clipCount: 1, duration: 8.2, voiceoverDuration: 6.7, mediaType: "video", mediaDuration: 6.8, ...o });

test("tighten: a still or short video padded to voice+1.5 comes down to voice+0.3", () => {
  const plan = planTightenGaps([scene({ mediaType: "image", mediaDuration: null }), scene({ sceneId: "t", mediaDuration: 6.8 })]);
  assert.deepEqual(plan.changes.map((c) => c.sceneId), ["s", "t"]);
  near(plan.changes[0].duration, 7.0, "image scene");
  near(plan.changes[1].duration, 7.0, "short video scene");
  near(plan.savedSeconds, 2.4, "seconds saved");
});

test("tighten: a video longer than its voice is left untrimmed", () => {
  const plan = planTightenGaps([scene({ mediaDuration: 10, duration: 10 }), scene({ sceneId: "u", mediaDuration: 8.2 })]);
  assert.equal(plan.changes.length, 0);
  assert.deepEqual(plan.skipped.map((s) => s.reason), ["video longer than voice", "video longer than voice"]);
});

test("tighten: unknown video length, no voice, split scenes and already-tight scenes are left alone", () => {
  const plan = planTightenGaps([
    scene({ sceneId: "a", mediaDuration: null }),
    scene({ sceneId: "b", voiceoverDuration: 0 }),
    scene({ sceneId: "c", clipCount: 2 }),
    scene({ sceneId: "d", duration: 7.0, mediaDuration: 6.8 }),
  ]);
  assert.equal(plan.changes.length, 0);
  assert.deepEqual(plan.skipped.map((s) => [s.sceneId, s.reason]), [
    ["a", "video length unknown"], ["b", "no voice"], ["c", "split into several blocks"], ["d", "already tight"],
  ]);
});

test("the three places that pad a voiced scene use the shared 0.3 s rule, not + 1.5", () => {
  for (const f of ["src/reducers/timelineReducer.js", "src/pages/EditorV2.jsx", "src/hooks/useVoiceoverEngine.js"]) {
    const src = fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /(voDur|__voDuration|duration)\s*\+\s*1\.5/, `${f} still adds 1.5`);
  }
});

test("a Tighten gaps button exists and is wired through the editor", () => {
  const seq = fs.readFileSync(new URL("../src/components/SequencerPanel.jsx", import.meta.url), "utf8");
  const ed = fs.readFileSync(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
  assert.match(seq, /Tighten gaps/);
  assert.match(seq, /onTightenGaps/);
  assert.match(ed, /onTightenGaps=\{/);
  assert.match(ed, /planTightenGaps/);
});

test("scenes record their kind in mediaType (the editor's field), and type is accepted too", () => {
  assert.equal(isImageScene({ mediaType: "image" }), true);
  assert.equal(isImageScene({ type: "image" }), true);
  assert.equal(isImageScene({ mediaType: "video" }), false);
  assert.equal(isImageScene({}), false);
  const ed = fs.readFileSync(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
  assert.match(ed, /isImageScene\(sc\)/);
  assert.doesNotMatch(ed, /sc\.type === "image"/);
});

test("sceneFootageLength: the recorded file length, else the length a video scene already has, never for a still", () => {
  near(sceneFootageLength({ mediaType: "video", sourceDuration: 20.15, duration: 19.7 }), 20.15, "recorded length wins");
  near(sceneFootageLength({ mediaType: "video", duration: 20 }), 20, "no recorded length: the scene's own length");
  assert.equal(sceneFootageLength({ mediaType: "image", duration: 5 }), null);
  assert.equal(sceneFootageLength({ type: "image", sourceDuration: 5 }), null);
  assert.equal(sceneFootageLength({ duration: 5 }), null, "kind unknown: not assumed to be video");
  assert.equal(sceneFootageLength(null), null);
});

test("a new 8.5 s voice on a 20 s video scene that never recorded its file length keeps the 20 s (reel 22501619 bug)", () => {
  const scene = { mediaType: "video", duration: 20, trimEnd: 20 }; // no sourceDuration
  near(voiceFitDuration({ voiceoverDuration: 8.5, mediaDuration: sceneFootageLength(scene) }), 20, "video not cut to the voice");
  // a still, or a voice longer than the video, still follows the voice
  near(voiceFitDuration({ voiceoverDuration: 8.5, mediaDuration: sceneFootageLength({ mediaType: "image", duration: 20 }) }), 8.8, "still");
  near(voiceFitDuration({ voiceoverDuration: 25, mediaDuration: sceneFootageLength(scene) }), 25.3, "voice longer than the video");
});

test("both places that apply a new voice read the footage length through sceneFootageLength", () => {
  for (const f of ["src/hooks/useVoiceoverEngine.js", "src/pages/EditorV2.jsx"]) {
    const src = fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
    assert.ok(/mediaDuration: sceneFootageLength\(/.test(src), f);
  }
});

test("sceneFootageLength: a trimmed video counts only the part it plays, so re-voicing does not stretch it", () => {
  const trimmed = { mediaType: "video", sourceDuration: 6.04, trimStart: 0, trimEnd: 3, duration: 3 };
  near(sceneFootageLength(trimmed), 3, "trimmed end");
  near(sceneFootageLength({ ...trimmed, trimStart: 1 }), 2, "trimmed both ends");
  near(voiceFitDuration({ voiceoverDuration: 1.7, mediaDuration: sceneFootageLength(trimmed) }), 3, "shorter voice keeps the trim");
  near(voiceFitDuration({ voiceoverDuration: 4, mediaDuration: sceneFootageLength(trimmed) }), 4.3, "longer voice still fits");
  near(sceneFootageLength({ mediaType: "video", sourceDuration: 6, trimStart: 2, duration: 4 }), 4, "start trimmed only");
  near(sceneFootageLength({ mediaType: "video", sourceDuration: 6.04, trimEnd: 6, duration: 6 }), 6.04, "untrimmed keeps the file length");
});

test("re-voicing saves trimEnd as start trim + length, so a start-trimmed scene is not cut short", () => {
  const src = fs.readFileSync(new URL("../src/hooks/useVoiceoverEngine.js", import.meta.url), "utf8");
  assert.ok(src.includes("trimEnd: (Number(scene.trimStart) || 0) + clipDuration"));
});

test("a long stock clip picked for the user does not stretch its scene", () => {
  const stock = { mode: "stock", mediaType: "video", duration: 3, mediaUrl: "https://videos.pexels.com/video-files/1/a.mp4" };
  assert.equal(planLengthFromProbe(stock, 40, 3), null);
  assert.equal(planLengthFromProbe({ ...stock, voiceoverDuration: 4 }, 40, 4.3), null);
});

test("the user's own video still grows to its full length", () => {
  const own = { mediaType: "video", duration: 3, mediaUrl: "https://onyx-reelz.com/media/mine.mp4", voiceoverDuration: 4 };
  assert.deepEqual(planLengthFromProbe(own, 40, 4.3), { duration: 40, sourceDuration: 40 });
});
