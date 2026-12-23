import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { splitClip, splitVolumePoints, trimVolumePointsStart, envelopeLocalTime, trimStartActions } from "../src/utils/clipTiming.js";
import { evalVolumeEnvelope, timelineReducer, makeInitialState, makeClip } from "../src/reducers/timelineReducer.js";

const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const P = [{ t: 0, v: 100 }, { t: 4, v: 100 }, { t: 6, v: 20 }, { t: 10, v: 20 }]; // a clip 10 s long

describe("splitting a clip re-cuts its volume points", () => {
  test("the left half keeps the points before the cut plus one on the cut; the right half starts at its own 0", () => {
    const [l, r] = splitVolumePoints(P, 5);
    assert.deepEqual(l, [{ t: 0, v: 100 }, { t: 4, v: 100 }, { t: 5, v: 60 }]);
    assert.deepEqual(r, [{ t: 0, v: 60 }, { t: 1, v: 20 }, { t: 5, v: 20 }]);
  });
  test("a cut exactly on a point does not duplicate it", () => {
    const [l, r] = splitVolumePoints(P, 4);
    assert.deepEqual(l.map((p) => p.t), [0, 4]);
    assert.deepEqual(r.map((p) => p.t), [0, 2, 6]);
  });
  test("no points stays no points; a single point (a flat level) stays flat on both halves", () => {
    assert.deepEqual(splitVolumePoints(null, 5), [null, null]);
    assert.deepEqual(splitVolumePoints([], 5), [null, null]);
    const [l, r] = splitVolumePoints([{ t: 3, v: 40 }], 5);
    assert.equal(evalVolumeEnvelope(l, 1), 40); assert.equal(evalVolumeEnvelope(r, 1), 40);
  });
  test("the input array is not changed", () => { const copy = JSON.parse(JSON.stringify(P)); splitVolumePoints(P, 5); assert.deepEqual(P, copy); });
  test("PROPERTY: each half sounds exactly like the original did over its part (500 random clips)", () => {
    let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) & 0x7fffffff) / 0x7fffffff;
    for (let round = 0; round < 500; round++) {
      const len = 2 + rnd() * 20, n = 2 + Math.floor(rnd() * 6);
      const pts = Array.from({ length: n }, () => ({ t: +(rnd() * len).toFixed(3), v: Math.round(rnd() * 100) })).sort((a, b) => a.t - b.t);
      const T = 0.3 + rnd() * (len - 0.6);
      const [l, r] = splitVolumePoints(pts, T);
      for (let k = 0; k <= 20; k++) {
        const u = (T * k) / 20; assert.ok(close(evalVolumeEnvelope(l, u), evalVolumeEnvelope(pts, u), 1e-6), `left at ${u} (round ${round})`);
        const w = ((len - T) * k) / 20; assert.ok(close(evalVolumeEnvelope(r, w), evalVolumeEnvelope(pts, T + w), 1e-6), `right at ${w} (round ${round})`);
      }
    }
  });
  test("splitClip hands each half its own points, and leaves a clip with no envelope alone", () => {
    const clip = { id: "c", startTime: 2, trimStart: 1, trimEnd: 11, speed: 1, volumePoints: P };
    const [a, b] = splitClip(clip, 7, "d");                  // 5 s into the clip
    assert.deepEqual(a.volumePoints, [{ t: 0, v: 100 }, { t: 4, v: 100 }, { t: 5, v: 60 }]);
    assert.deepEqual(b.volumePoints, [{ t: 0, v: 60 }, { t: 1, v: 20 }, { t: 5, v: 20 }]);
    const [c, d] = splitClip({ ...clip, volumePoints: null }, 7, "e");
    assert.equal(c.volumePoints, null); assert.equal(d.volumePoints, null);
  });
  test("the SPLIT_CLIP action in the reducer does the same on a real audio clip", () => {
    const s = makeInitialState();
    s.tracks.find((t) => t.key === "music").clips.push(makeClip({ id: "m", trackKey: "music", type: "audio", startTime: 0, duration: 10, trimStart: 0, trimEnd: 10, src: "m.mp3", volumePoints: P }));
    const out = timelineReducer(s, { type: "SPLIT_CLIP", clipId: "m", atTime: 5 });
    const clips = out.tracks.find((t) => t.key === "music").clips;
    assert.equal(clips.length, 2);
    assert.deepEqual(clips[0].volumePoints.at(-1), { t: 5, v: 60 });
    assert.deepEqual(clips[1].volumePoints[0], { t: 0, v: 60 });
  });
});

describe("trimming the start re-cuts volume points", () => {
  test("trimming in by d: the envelope now starts d seconds later in the old envelope", () => {
    const out = trimVolumePointsStart(P, 5);
    assert.deepEqual(out, [{ t: 0, v: 60 }, { t: 1, v: 20 }, { t: 5, v: 20 }]);
  });
  test("trimming out (negative d) reveals earlier footage: the first level holds, everything shifts right", () => {
    const out = trimVolumePointsStart(P, -2);
    assert.deepEqual(out.slice(0, 3), [{ t: 0, v: 100 }, { t: 2, v: 100 }, { t: 6, v: 100 }]);
    assert.equal(evalVolumeEnvelope(out, 8), evalVolumeEnvelope(P, 6));
  });
  test("no change (d = 0), no points, junk: returned as they are", () => {
    assert.deepEqual(trimVolumePointsStart(P, 0), P);
    assert.equal(trimVolumePointsStart(null, 3), null);
    assert.deepEqual(trimVolumePointsStart([], 3), []);
  });
  test("PROPERTY: after a left trim the clip sounds like the original from the new start (500 random)", () => {
    let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let round = 0; round < 500; round++) {
      const len = 3 + rnd() * 20, n = 2 + Math.floor(rnd() * 6);
      const pts = Array.from({ length: n }, () => ({ t: +(rnd() * len).toFixed(3), v: Math.round(rnd() * 100) })).sort((a, b) => a.t - b.t);
      const d = (rnd() - 0.3) * (len - 1);                       // mostly in, sometimes out
      const out = trimVolumePointsStart(pts, d);
      for (let k = 0; k <= 20; k++) {
        const u = ((len - Math.max(d, 0)) * k) / 20;
        const want = evalVolumeEnvelope(pts, Math.max(0, u + d));
        assert.ok(close(evalVolumeEnvelope(out, u), want, 1e-6), `round ${round}: at ${u}, d ${d}`);
      }
    }
  });
  test("the handler passes the re-cut points with the trim, computed from the clip as it was when the drag began", async () => {
    // the handler's dispatches now come from trimStartActions (utils/clipTiming.js)
    const src = await readFile(new URL("../src/components/SequencerPanel.jsx", import.meta.url), "utf8");
    assert.match(src, /trimStartActions\(clip, dSec, gesture, bounds\)/);
    const clip = { id: "m", trackKey: "music", startTime: 0, trimStart: 0, trimEnd: 10, volumePoints: P };
    const [trim] = trimStartActions(clip, 2, "g");
    assert.equal(trim.type, "TRIM_CLIP");
    assert.deepEqual(trim.volumePoints, trimVolumePointsStart(P, 2));
    assert.equal(trimStartActions({ ...clip, volumePoints: null }, 2, "g")[0].volumePoints, undefined);
  });
  test("TRIM_CLIP stores the points it is given, and leaves them alone when none are given", () => {
    const s = makeInitialState();
    s.tracks.find((t) => t.key === "music").clips.push(makeClip({ id: "m", trackKey: "music", type: "audio", startTime: 0, duration: 10, trimStart: 0, trimEnd: 10, src: "m.mp3", volumePoints: P }));
    const a = timelineReducer(s, { type: "TRIM_CLIP", clipId: "m", trimStart: 2, trimEnd: 10, volumePoints: [{ t: 0, v: 5 }, { t: 1, v: 6 }] });
    assert.deepEqual(a.tracks.find((t) => t.key === "music").clips[0].volumePoints, [{ t: 0, v: 5 }, { t: 1, v: 6 }]);
    const b = timelineReducer(s, { type: "TRIM_CLIP", clipId: "m", trimStart: 0, trimEnd: 8 });
    assert.deepEqual(b.tracks.find((t) => t.key === "music").clips[0].volumePoints, P);
  });
});

describe("the preview reads the envelope from the clip's visible start, as the editor draws it and the export applies it", () => {
  test("envelopeLocalTime is the time since the clip starts on the timeline: trimStart is NOT added", () => {
    assert.equal(envelopeLocalTime({ startTime: 10, trimStart: 7 }, 13), 3);
    assert.equal(envelopeLocalTime({ startTime: 10, trimStart: 0 }, 13), 3);
    assert.equal(envelopeLocalTime({ startTime: 10, trimStart: 7 }, 9), 0, "before the clip: 0, never negative");
  });
  test("the preview uses it for the envelope, and trimStart only for seeking the audio file", async () => {
    const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.doesNotMatch(src, /const clipLocalTimeForVolume = newPH - clip\.startTime \+ clip\.trimStart/);
    assert.match(src, /evalVolumeEnvelope\(clip\.volumePoints, envelopeLocalTime\(clip, newPH\)\)/);
    assert.match(src, /const sourceTime = newPH - clip\.startTime \+ clip\.trimStart/);
  });
});
