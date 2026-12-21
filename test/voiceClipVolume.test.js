// Run with: npm test
// A voice clip's own volume slider and mute (the clip inspector's VOLUME_CLIP / mute) used to do nothing: the preview read only the
// global Voice slider and the TRACK's mute, and the export sent only the global volume. Now both multiply in the clip's own value.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { previewGain } from "../src/utils/previewGain.js";
import { voicePiecesForVideoClip } from "../src/utils/voiceoverExport.js";
import { AUDIO_CEILING_MULTIPLIERS } from "../shared/audioConstants.js";

const base = { key: "voiceover", sliderVol: 1, trackVol: 100, trackMuted: false, envelopeV: 100, ceiling: AUDIO_CEILING_MULTIPLIERS.voiceover };
const near = (a, b) => Math.abs(a - b) < 1e-9;

describe("previewGain (what the editor preview plays)", () => {
  test("an untouched voice clip plays at full level", () => assert.ok(near(previewGain({ ...base, clip: { volume: 100 } }), 1)));
  test("a clip without a volume field is the same as 100", () => assert.ok(near(previewGain({ ...base, clip: {} }), 1)));
  test("the clip's own slider scales it, over the whole 0-100 range (the voice's 2.5x export headroom cannot be played, so the preview is relative to full)", () => {
    for (const v of [0, 10, 40, 50, 73, 100]) assert.ok(near(previewGain({ ...base, clip: { volume: v } }), v / 100), String(v));
  });
  test("the global Voice slider is audible below 100 too (it used to be clamped away by the headroom)", () => {
    assert.ok(near(previewGain({ ...base, sliderVol: 0.5, clip: { volume: 100 } }), 0.5));
  });
  test("global x track x clip x envelope multiply", () => {
    assert.ok(near(previewGain({ ...base, sliderVol: 0.8, trackVol: 50, envelopeV: 50, clip: { volume: 50 } }), 0.8 * 0.5 * 0.5 * 0.5));
  });
  test("a muted clip is silent, a muted track is silent, a clip at 0% is silent", () => {
    assert.equal(previewGain({ ...base, clip: { volume: 100, muted: true } }), 0);
    assert.equal(previewGain({ ...base, trackMuted: true, clip: { volume: 100 } }), 0);
    assert.equal(previewGain({ ...base, clip: { volume: 0 } }), 0);
  });
  test("never above 1 and never below 0, whatever it is given", () => {
    assert.equal(previewGain({ ...base, sliderVol: 3, clip: { volume: 300 } }), 1);
    assert.equal(previewGain({ ...base, sliderVol: -1, clip: { volume: 100 } }), 0);
  });
  test("music and stems are exactly as before (a music clip's own volume and mute are not read)", () => {
    const old = (sliderVol, trackVol, ceiling, envelopeV) => Math.min(1, Math.max(0, sliderVol * (trackVol / 100) * ceiling * (envelopeV / 100)));
    const ceiling = AUDIO_CEILING_MULTIPLIERS.music;
    assert.ok(near(previewGain({ key: "music", sliderVol: 0.6, trackVol: 100, trackMuted: false, envelopeV: 100, ceiling, clip: { volume: 30, muted: true } }), old(0.6, 100, ceiling, 100)));
    assert.ok(near(previewGain({ key: "stem-1", sliderVol: 1, trackVol: 100, trackMuted: false, envelopeV: 100, ceiling: 1, clip: { volume: 30 } }), 1));
  });
});

describe("the export's voice pieces carry the clip's volume", () => {
  const vclip = { id: "v1", sceneId: "s1", startTime: 0, trimStart: 0, trimEnd: 4, src: "a.mp3" };
  const video = { id: "c1", sceneId: "s1", startTime: 0, trimStart: 0, trimEnd: 6 };
  const pieces = (vos, baseVolume) => voicePiecesForVideoClip({ videoClip: video, videoClips: [video], voClips: vos, sceneHasVoice: true, baseVolume });
  test("an untouched clip adds no volume field: the request is byte-for-byte what it was", () => {
    assert.deepEqual(pieces([{ ...vclip, volume: 100 }], 100), [{ trimStart: 0, trimEnd: 4, offset: 0 }]);
    assert.deepEqual(pieces([{ ...vclip }], 100), [{ trimStart: 0, trimEnd: 4, offset: 0 }]);
    assert.deepEqual(pieces([{ ...vclip, volume: 100 }], 80), [{ trimStart: 0, trimEnd: 4, offset: 0 }]);
  });
  test("a clip at 50% is sent as half of the scene's voice volume", () => {
    assert.equal(pieces([{ ...vclip, volume: 50 }], 100)[0].volume, 50);
    assert.equal(pieces([{ ...vclip, volume: 50 }], 80)[0].volume, 40);
  });
  test("a muted clip is sent at 0", () => assert.equal(pieces([{ ...vclip, volume: 100, muted: true }], 100)[0].volume, 0));
  test("each piece of a split voice carries its own clip's volume", () => {
    const a = { ...vclip, id: "a", trimEnd: 2, volume: 100 }, b = { ...vclip, id: "b", startTime: 3, trimStart: 2, trimEnd: 4, volume: 30 };
    const p = pieces([a, b], 100);
    assert.equal(p[0].volume, undefined); assert.equal(p[1].volume, 30);
  });
  test("it keeps the envelope and the rest of the piece", () => {
    const p = pieces([{ ...vclip, volume: 60, volumePoints: [{ t: 0, v: 100 }, { t: 2, v: 50 }] }], 100)[0];
    assert.equal(p.volume, 60); assert.equal(p.volumePoints.length, 2); assert.equal(p.trimEnd, 4);
  });
});

describe("wiring", () => {
  test("EditorV2 plays through previewGain and sends the scene's voice volume as the base", async () => {
    const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.match(src, /previewGain\(/);
    assert.match(src, /baseVolume:\s*trackLevel\(scene\.voiceoverVolume \?\? voiceoverVolume/);
  });
  test("a voice clip made from a scene's voice starts at 100% (the global slider is applied once, not baked into the clip)", async () => {
    const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.doesNotMatch(src, /volume:\s+voiceoverVolume \?\? 100,\n\s+label:\s+"VO"/);
  });
});
