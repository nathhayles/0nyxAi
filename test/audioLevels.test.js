// Run with: npm test
// Preview/export agreement for audio levels: the voice, music and SFX TRACK's own volume and mute, the SFX clip's own volume, and
// 0.3 s clip fades on audio clips. The export request used to ignore the track settings the preview applied.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { trackLevel, clipFadeSeconds, fadeFactor, FADE_SECONDS } from "../src/utils/audioLevels.js";
import { previewGain } from "../src/utils/previewGain.js";
import { AUDIO_CEILING_MULTIPLIERS as C } from "../shared/audioConstants.js";

const near = (a, b) => Math.abs(a - b) < 1e-9;

describe("trackLevel: what a track's own volume and mute do to a level the export sends", () => {
  test("no track, or an untouched track: the level is unchanged", () => {
    assert.equal(trackLevel(80, undefined), 80);
    assert.equal(trackLevel(80, { volume: 100, muted: false }), 80);
    assert.equal(trackLevel(80, {}), 80);
  });
  test("the track's volume scales it; a muted track is 0", () => {
    assert.equal(trackLevel(80, { volume: 50 }), 40);
    assert.equal(trackLevel(60, { volume: 100, muted: true }), 0);
  });
  test("a missing level stays missing (the server's default applies)", () => {
    assert.equal(trackLevel(undefined, { volume: 50 }), undefined);
  });
});

describe("fades", () => {
  test("a clip's fade toggles are 0.3 s ramps; none = 0", () => {
    assert.equal(FADE_SECONDS, 0.3);
    assert.deepEqual(clipFadeSeconds({ fadeIn: true, fadeOut: false }), { fadeIn: 0.3, fadeOut: 0 });
    assert.deepEqual(clipFadeSeconds({}), { fadeIn: 0, fadeOut: 0 });
    assert.deepEqual(clipFadeSeconds(null), { fadeIn: 0, fadeOut: 0 });
  });
  test("fadeFactor ramps 0 -> 1 over the first 0.3 s and 1 -> 0 over the last 0.3 s of the clip's visible length", () => {
    const clip = { fadeIn: true, fadeOut: true, trimStart: 0, trimEnd: 4 };
    assert.ok(near(fadeFactor(clip, 0), 0));
    assert.ok(near(fadeFactor(clip, 0.15), 0.5));
    assert.ok(near(fadeFactor(clip, 0.3), 1));
    assert.ok(near(fadeFactor(clip, 2), 1));
    assert.ok(near(fadeFactor(clip, 3.85), 0.5));
    assert.ok(near(fadeFactor(clip, 4), 0));
  });
  test("a clip with no fade is always 1, and only the chosen side ramps", () => {
    assert.equal(fadeFactor({ trimStart: 0, trimEnd: 4 }, 0), 1);
    const inOnly = { fadeIn: true, trimStart: 1, trimEnd: 5 };   // visible length 4
    assert.ok(near(fadeFactor(inOnly, 0.15), 0.5)); assert.equal(fadeFactor(inOnly, 3.99), 1);
  });
  test("in and out never overlap on a short clip", () => {
    const clip = { fadeIn: true, fadeOut: true, trimStart: 0, trimEnd: 0.4 };
    for (const t of [0, 0.1, 0.2, 0.3, 0.4]) assert.ok(fadeFactor(clip, t) >= 0 && fadeFactor(clip, t) <= 1);
  });
});

describe("previewGain with fades and the SFX clip's own volume", () => {
  const base = { trackVol: 100, trackMuted: false, envelopeV: 100 };
  test("a fade multiplies into the voice, music and SFX level", () => {
    const clip = { fadeIn: true, trimStart: 0, trimEnd: 4 };
    for (const [key, ceiling] of [["voiceover", C.voiceover], ["music", C.music], ["sfx", C.sfx]]) {
      const full = previewGain({ key, sliderVol: 0.4, ceiling, ...base, clip, localTime: 2 });   // 0.4 so nothing is clamped at 1
      const half = previewGain({ key, sliderVol: 0.4, ceiling, ...base, clip, localTime: 0.15 });
      assert.ok(full > 0 && near(half, full * 0.5), `${key}: ${half} vs ${full}`);
    }
  });
  test("no fade and no localTime: exactly the old levels (nothing changes for a clip without a fade)", () => {
    const old = (s, t, c, e) => Math.min(1, Math.max(0, s * (t / 100) * c * (e / 100)));
    assert.ok(near(previewGain({ key: "music", sliderVol: 0.6, ceiling: C.music, ...base, clip: { volume: 100 } }), old(0.6, 100, C.music, 100)));
  });
  test("SFX: the clip's own volume (not the music slider) sets the level, as the export does", () => {
    const g = (vol) => previewGain({ key: "sfx", sliderVol: 0.6, ceiling: C.sfx, ...base, clip: { volume: vol } });
    assert.ok(near(g(50), 0.5 * C.sfx), "50% x the SFX ceiling");
    assert.ok(g(80) < g(100) || g(100) === 1);
    assert.ok(near(g(0), 0));
  });
  test("SFX without a clip volume falls back to the SFX slider", () => {
    assert.ok(near(previewGain({ key: "sfx", sliderVol: 0.5, ceiling: C.sfx, ...base, clip: {} }), 0.5 * C.sfx));
  });
  test("music: the clip's own volume is NOT read (the Music volume slider is the one level, in preview and export alike)", () => {
    const a = previewGain({ key: "music", sliderVol: 0.6, ceiling: C.music, ...base, clip: { volume: 100 } });
    const b = previewGain({ key: "music", sliderVol: 0.6, ceiling: C.music, ...base, clip: { volume: 10 } });
    assert.equal(a, b);
  });
});

describe("wiring", () => {
  test("the export request applies each track's volume and mute and carries the fades", async () => {
    const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.match(src, /trackLevel\(/);
    assert.match(src, /clipFadeSeconds\(/);
    assert.match(src, /musicFadeIn/);
    assert.match(src, /musicFadeOut/);
  });
  test("the preview's audio loop passes the clip and its local time to previewGain, and SFX has its own volume ref", async () => {
    const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.match(src, /gainArgs = \{[^}]*localTime/);
    assert.match(src, /previewGain\(gainArgs\)/);
    assert.match(src, /sfxVolumeRef/);
    assert.doesNotMatch(src, /\{ key: "sfx",\s+volRef: musicVolumeRef \}/);
  });
  test("the clip menu offers fade in / out on audio clips too", async () => {
    const src = await readFile(new URL("../src/components/SequencerPanel.jsx", import.meta.url), "utf8");
    assert.match(src, /isAudioClip/);
    assert.match(src, /\(isVideo \|\| isBRoll \|\| isAudioClip\)/);
  });
  test("a music clip's volume slider drives the one Music volume", async () => {
    const src = await readFile(new URL("../src/components/SequencerPanel.jsx", import.meta.url), "utf8");
    assert.match(src, /setMusicVolume/);
  });
});

describe("voice pieces carry the clip's fades on the piece that holds the clip's start / end", async () => {
  const { voicePiecesForVideoClip } = await import("../src/utils/voiceoverExport.js");
  const v1 = { id: "c1", sceneId: "s1", startTime: 0, trimStart: 0, trimEnd: 3 }, v2 = { id: "c2", sceneId: "s1", startTime: 3, trimStart: 0, trimEnd: 3 };
  const vo = (over = {}) => ({ id: "v", sceneId: "s1", startTime: 0.5, trimStart: 0, trimEnd: 5, src: "a.mp3", ...over });
  const pieces = (video, vos, all = [video]) => voicePiecesForVideoClip({ videoClip: video, videoClips: all, voClips: vos, sceneHasVoice: true });
  test("one video clip: both fades on its one piece", () => {
    const p = pieces(v1, [vo({ trimEnd: 2, fadeIn: true, fadeOut: true })])[0];
    assert.equal(p.fadeIn, 0.3); assert.equal(p.fadeOut, 0.3);
  });
  test("no fade: no fade keys, the piece is exactly what it was", () => {
    assert.deepEqual(pieces(v1, [vo({ trimEnd: 2 })]), [{ trimStart: 0, trimEnd: 2, offset: 0.5 }]);
  });
  test("a voice clip split across two video clips: the first piece has the fade-in, the second the fade-out", () => {
    const both = [v1, v2], clip = vo({ fadeIn: true, fadeOut: true });
    const first = pieces(v1, [clip], both)[0], second = pieces(v2, [clip], both)[0];
    assert.equal(first.fadeIn, 0.3); assert.equal(first.fadeOut, undefined);
    assert.equal(second.fadeIn, undefined); assert.equal(second.fadeOut, 0.3);
  });
});

describe("the caption background colour is sent only when set (each style then has its own default, as in the preview)", () => {
  test("the export request has no fallback colour", async () => {
    const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.match(src, /caption_bg_color:\s+scene\.caption_bg_color \|\| brand\?\.caption_bg_color \|\| undefined/);
    assert.doesNotMatch(src, /caption_bg_color:\s+scene\.caption_bg_color \|\| brand\?\.caption_bg_color \|\| "rgba\(0,0,0,0\.82\)"/);
  });
});
