// Run with: npm test
// Bug report 2026-12-18: voice applied, waveforms drawn, preview silent, the voice panel's slider said 100% but its speaker icon looked muted.
// The slider/label used `voiceoverVolume ?? 100` while the icon and the preview used the raw value, so a non-finite value
// (undefined/NaN) showed 100%, a muted icon, and played at gain NaN -> 0. These tests pin the hardening.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { previewGain, explainSilentGain } from "../src/utils/previewGain.js";
import { normalizeVoiceVolume, voiceVolumeLevel01 } from "../src/utils/voiceVolume.js";
import { playClipElement, clearPlayFailed, makeWarnOnce } from "../src/utils/previewPlay.js";

const base = { key: "voiceover", sliderVol: 1, trackVol: 100, trackMuted: false, envelopeV: 100, ceiling: 1, clip: { volume: 100 } };

describe("(a) previewGain: a non-finite slider value is full level, never silence", () => {
  for (const bad of [NaN, null, undefined, Infinity, "x"]) {
    test(`sliderVol ${String(bad)}`, () => assert.equal(previewGain({ ...base, sliderVol: bad }), 1));
  }
  test("a real 0 slider is still silent and a real 0.5 is still 0.5", () => {
    assert.equal(previewGain({ ...base, sliderVol: 0 }), 0);
    assert.equal(previewGain({ ...base, sliderVol: 0.5 }), 0.5);
  });
  test("music and sfx get the same rule", () => {
    assert.equal(previewGain({ key: "music", sliderVol: NaN, ceiling: 0.3 }), 0.3);
    assert.equal(previewGain({ key: "sfx", sliderVol: NaN, clip: {} }), 1);
  });
});

describe("(b) one normalised voice volume for the slider, the label, the icon and the preview", () => {
  test("normalizeVoiceVolume", () => {
    assert.equal(normalizeVoiceVolume(undefined), 100);
    assert.equal(normalizeVoiceVolume(null), 100);
    assert.equal(normalizeVoiceVolume(NaN), 100);
    assert.equal(normalizeVoiceVolume("abc"), 100);
    assert.equal(normalizeVoiceVolume(0), 0);          // a real mute stays a mute
    assert.equal(normalizeVoiceVolume("40"), 40);
    assert.equal(normalizeVoiceVolume(-5), 0);
    assert.equal(normalizeVoiceVolume(250), 100);
  });
  test("voiceVolumeLevel01 is the 0-1 level the preview and the audio element use", () => {
    assert.equal(voiceVolumeLevel01(undefined), 1);
    assert.equal(voiceVolumeLevel01(NaN), 1);
    assert.equal(voiceVolumeLevel01(0), 0);
    assert.equal(voiceVolumeLevel01(40), 0.4);
  });
  test("the panel and the editor read the normalised value (no raw `voiceoverVolume > 0` / `?? 100`)", async () => {
    const panel = await readFile(new URL("../src/components/VoiceOverPanel.jsx", import.meta.url), "utf8");
    assert.match(panel, /normalizeVoiceVolume/);
    assert.doesNotMatch(panel, /voiceoverVolume > 0 \?/);
    assert.doesNotMatch(panel, /voiceoverVolume \?\? 100/);
    const editor = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.match(editor, /voiceoverVolumeRef\.current = voiceVolumeLevel01\(voiceoverVolume\)/);
  });
});

describe("(c) one rejected play() cannot silence a clip until reload", () => {
  const el = (rejectWith) => ({ dataset: {}, play: () => (rejectWith ? Promise.reject(Object.assign(new Error("x"), { name: rejectWith })) : Promise.resolve()) });
  test("AbortError (play interrupted by a pause/seek) is not remembered", async () => {
    const e = el("AbortError"); await playClipElement(e, { clipId: "c", src: "s" });
    assert.equal(e.dataset.playFailed, undefined);
  });
  test("a real failure is remembered (stops the per-frame retry storm)", async () => {
    const e = el("NotAllowedError"); await playClipElement(e, { clipId: "c", src: "s", log: () => {} });
    assert.equal(e.dataset.playFailed, "1");
  });
  test("the next user play action clears the flag on every element", () => {
    const pool = new Map([["a", { dataset: { playFailed: "1" } }], ["b", { dataset: {} }]]);
    clearPlayFailed(pool);
    assert.equal(pool.get("a").dataset.playFailed, undefined);
  });
  test("EditorV2 clears the flags when the user presses play", async () => {
    const editor = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.match(editor, /clearPlayFailed\(audioElementsRef\.current\)/);
    assert.match(editor, /playClipElement\(el,/);
  });
});

describe("(d) muted narration does not play at 100% in the per-scene voice preview", () => {
  test("useVoiceoverEngine no longer uses (voiceoverVolume || 100)", async () => {
    const hook = await readFile(new URL("../src/hooks/useVoiceoverEngine.js", import.meta.url), "utf8");
    assert.doesNotMatch(hook, /voiceoverVolume \|\| 100/);
    assert.match(hook, /voiceVolumeLevel01\(voiceoverVolume\)/);
  });
});

describe("(e) say why the preview gain is 0, once per clip", () => {
  test("explainSilentGain names the input", () => {
    assert.match(explainSilentGain({ ...base, trackMuted: true }), /track is muted/);
    assert.match(explainSilentGain({ ...base, clip: { volume: 100, muted: true } }), /clip is muted/);
    assert.match(explainSilentGain({ ...base, sliderVol: 0 }), /slider is 0/);
    assert.match(explainSilentGain({ ...base, trackVol: 0 }), /track volume is 0/);
    assert.match(explainSilentGain({ ...base, clip: { volume: 0 } }), /clip volume is 0/);
    assert.match(explainSilentGain({ ...base, envelopeV: 0 }), /envelope is 0/);
    assert.match(explainSilentGain({ ...base, envelopeV: NaN }), /envelope is not a number/);
    assert.match(explainSilentGain({ ...base, trackVol: NaN }), /track volume is not a number/);
    assert.equal(explainSilentGain(base), null);
  });
  test("makeWarnOnce logs each clip once", () => {
    const lines = []; const warn = makeWarnOnce((...a) => lines.push(a.join(" ")));
    warn("clip1", "why"); warn("clip1", "why"); warn("clip2", "why");
    assert.equal(lines.length, 2);
    assert.match(lines[0], /clip1/);
  });
  test("EditorV2 warns when the preview gain is 0", async () => {
    const editor = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.match(editor, /explainSilentGain\(/);
  });
});
