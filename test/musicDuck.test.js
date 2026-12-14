// Run with: npm test
// "Fade down under the voice, up between": the volume keyframes for a music clip, generated from where the
// voice-over clips sit. The same points the editor draws, the preview plays and the export applies
// (backend test/music-envelope-parity.test.js checks the export against evalVolumeEnvelope).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { duckPoints, voiceSpans, DUCK_LEVELS } from "../src/utils/musicDuck.js";
import { evalVolumeEnvelope } from "../src/utils/clipTiming.js";
import { timelineReducer, makeInitialState, makeClip } from "../src/reducers/timelineReducer.js";

const near = (a, b, msg, eps = 0.5) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);
const vo = (start, len, extra = {}) => ({ startTime: start, trimStart: 0, trimEnd: len, ...extra });

test("voiceSpans: where each voice is heard on the timeline (trim counted), empty and zero-length clips dropped", () => {
  assert.deepEqual(voiceSpans([vo(2, 3), { startTime: 8, trimStart: 1, trimEnd: 4.5 }, vo(20, 0), vo(30, -1)]), [{ start: 2, end: 5 }, { start: 8, end: 11.5 }]);
  assert.deepEqual(voiceSpans([]), []);
  assert.deepEqual(voiceSpans(undefined), []);
});

test("one voice in the middle: full level, ramps down before it, held under it, ramps up after", () => {
  const pts = duckPoints({ spans: [{ start: 4, end: 9 }], clipStart: 0, clipLength: 20, level: 30, ramp: 0.5 });
  assert.deepEqual(pts, [{ t: 0, v: 100 }, { t: 3.5, v: 100 }, { t: 4, v: 30 }, { t: 9, v: 30 }, { t: 9.5, v: 100 }, { t: 20, v: 100 }]);
  near(evalVolumeEnvelope(pts, 1), 100, "before", 0.01);
  near(evalVolumeEnvelope(pts, 6), 30, "under the voice", 0.01);
  near(evalVolumeEnvelope(pts, 3.75), 65, "halfway down");
  near(evalVolumeEnvelope(pts, 15), 100, "after", 0.01);
});

test("several voices with real gaps between them: music comes back up between them", () => {
  const pts = duckPoints({ spans: [{ start: 2, end: 6 }, { start: 10, end: 14 }], clipStart: 0, clipLength: 20, level: 30, ramp: 0.3 });
  near(evalVolumeEnvelope(pts, 4), 30, "under the first", 0.01);
  near(evalVolumeEnvelope(pts, 8), 100, "between them", 0.01);
  near(evalVolumeEnvelope(pts, 12), 30, "under the second", 0.01);
});

test("voices only a beat apart (the 0.3 s of silence between scenes) keep the music down: no pumping", () => {
  const pts = duckPoints({ spans: [{ start: 2, end: 6 }, { start: 6.3, end: 10 }, { start: 10.3, end: 14 }], clipStart: 0, clipLength: 20, level: 30, ramp: 0.3 });
  for (const t of [4, 6.15, 8, 10.15, 12]) near(evalVolumeEnvelope(pts, t), 30, `down at ${t}`, 0.01);
  assert.equal(pts.filter((p) => p.v === 100).length, 4, "one dip: up before, up after, plus the two ends");
});

test("the clip's own start and length: points are local to the clip, clipped to it", () => {
  // the music clip starts at 10 s on the timeline and is 8 s long; voices at 8-12 (starts before the clip) and 16-30 (runs past it)
  const pts = duckPoints({ spans: [{ start: 8, end: 12 }, { start: 16, end: 30 }], clipStart: 10, clipLength: 8, level: 40, ramp: 0.3 });
  near(pts[0].t, 0, "first point at the clip's start");
  near(pts[pts.length - 1].t, 8, "last point at the clip's end");
  assert.ok(pts.every((p) => p.t >= 0 && p.t <= 8), "no point outside the clip");
  near(evalVolumeEnvelope(pts, 0.5), 40, "the voice already speaking when the clip starts: ducked from the first moment", 0.01);
  near(evalVolumeEnvelope(pts, 3.5), 100, "between", 0.01);
  near(evalVolumeEnvelope(pts, 7.5), 40, "the voice running past the end: ducked to the end", 0.01);
  assert.ok(pts.every((p, i) => i === 0 || p.t >= pts[i - 1].t), "times never go backwards");
});

test("voices outside the clip, or none at all: nothing to do", () => {
  assert.equal(duckPoints({ spans: [], clipStart: 0, clipLength: 10 }), null);
  assert.equal(duckPoints({ spans: [{ start: 50, end: 60 }], clipStart: 0, clipLength: 10 }), null);
  assert.equal(duckPoints({ spans: [{ start: 2, end: 3 }], clipStart: 0, clipLength: 0 }), null);
});

test("levels, and every point is a valid volume point", () => {
  assert.deepEqual(DUCK_LEVELS, { subtle: 55, medium: 30, strong: 15 });
  const pts = duckPoints({ spans: [{ start: 1, end: 3 }], clipStart: 0, clipLength: 6, level: DUCK_LEVELS.strong });
  assert.ok(pts.every((p) => Number.isFinite(p.t) && p.v >= 0 && p.v <= 100));
  assert.ok(pts.length >= 2);
});

test("the editor stores them on the music clip with one SET_VOLUME_POINTS", () => {
  let st = makeInitialState();
  const music = makeClip({ id: "m1", trackKey: "music", type: "audio", startTime: 0, duration: 20, trimStart: 0, trimEnd: 20, src: "m.mp3" });
  st.tracks.find((t) => t.key === "music").clips.push(music);
  const points = duckPoints({ spans: [{ start: 4, end: 9 }], clipStart: 0, clipLength: 20, level: 30 });
  st = timelineReducer(st, { type: "SET_VOLUME_POINTS", clipId: "m1", points });
  assert.deepEqual(st.tracks.find((t) => t.key === "music").clips[0].volumePoints, points);
});

test("the timeline has a button for it on the music clip", () => {
  const seq = fs.readFileSync(new URL("../src/components/SequencerPanel.jsx", import.meta.url), "utf8");
  assert.match(seq, /Fade down under voice/);
  assert.match(seq, /duckPoints\(/);
  assert.match(seq, /selectedClip\.trackKey === "music"/);
});
