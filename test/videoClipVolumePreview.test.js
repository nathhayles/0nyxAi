import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as timing from "../src/utils/clipTiming.js";

// A video clip's own sound in the editor preview ignored the clip's volume points (the export applies them). The level a
// <video> element gets is now one helper, sourceAudioVolumeAt(scene, clip, playhead) -> 0..1, used at every place that sets it.
const pts = [{ t: 0, v: 100 }, { t: 2, v: 10 }, { t: 4, v: 10 }];

describe("sourceAudioVolumeAt", () => {
  test("with no volume points it is the scene's source-audio volume, as before", () => {
    assert.equal(typeof timing.sourceAudioVolumeAt, "function", "sourceAudioVolumeAt is exported from utils/clipTiming.js");
    assert.equal(timing.sourceAudioVolumeAt({ sourceAudioVolume: 40 }, { startTime: 0 }, 1), 0.4);
    assert.equal(timing.sourceAudioVolumeAt({}, { startTime: 0 }, 1), 1, "no volume set = 100%");
    assert.equal(timing.sourceAudioVolumeAt(undefined, undefined, 0), 1);
  });
  test("the clip's volume points scale it, read at the clip's own time (playhead - startTime)", () => {
    const clip = { startTime: 10, volumePoints: pts };
    const at = (ph) => timing.sourceAudioVolumeAt({ sourceAudioVolume: 100 }, clip, ph);
    assert.equal(at(10), 1);
    assert.ok(Math.abs(at(11) - 0.55) < 1e-9, "halfway down the first ramp");
    assert.ok(Math.abs(at(12) - 0.1) < 1e-9);
    assert.ok(Math.abs(at(20) - 0.1) < 1e-9, "flat after the last point");
  });
  test("the scene volume and the envelope multiply", () => {
    assert.ok(Math.abs(timing.sourceAudioVolumeAt({ sourceAudioVolume: 50 }, { startTime: 0, volumePoints: pts }, 2) - 0.05) < 1e-9);
  });
  test("a trimmed or sped-up clip reads the envelope at timeline time, like the export (not at the file position)", () => {
    const clip = { startTime: 5, trimStart: 3, speed: 2, volumePoints: pts };
    assert.ok(Math.abs(timing.sourceAudioVolumeAt({}, clip, 7) - 0.1) < 1e-9);
  });
  test("always inside 0..1, and never NaN", () => {
    for (const v of [-50, 0, 100, 250, undefined, null, "abc"]) {
      const g = timing.sourceAudioVolumeAt({ sourceAudioVolume: v }, { startTime: 0, volumePoints: [{ t: 0, v: 300 }, { t: 1, v: -20 }] }, 0.5);
      assert.ok(Number.isFinite(g) && g >= 0 && g <= 1, `${v} -> ${g}`);
    }
  });
});

describe("wiring in the editor", () => {
  const read = (p) => readFile(new URL(p, import.meta.url), "utf8");
  test("every place that sets a scene video's volume goes through the helper (5 sites: 2 scrub, play loop, transition, same-clip tick)", async () => {
    const src = await read("../src/pages/EditorV2.jsx");
    // the two scrub paths call the helper; the three playing paths call applySourceAudio, which uses it and sets mute too
    assert.equal((src.match(/sourceAudioVolumeAt\(/g) || []).length, 2);
    assert.equal((src.match(/applySourceAudio\((vidEl|curUpT\.video),/g) || []).length, 3);
    assert.doesNotMatch(src, /sourceAudioVolume \?\? 100\) \/ 100/, "a raw preview read of sourceAudioVolume would skip the volume points again (the export payload read is fine)");
  });
  test("continuous playback: the 'same clip still active' A-roll upload branch sets the volume EVERY tick (the envelope moves while playing)", async () => {
    const src = await read("../src/pages/EditorV2.jsx");
    const i = src.indexOf("Same clip still active -- keep the current slot's playback in sync.");
    assert.ok(i > 0, "branch found");
    assert.match(src.slice(i, i + 900), /applySourceAudio\(curUpT\.video, .*clip, newPH, videoRow\(tracksRef\.current\)\)/);
  });
});
