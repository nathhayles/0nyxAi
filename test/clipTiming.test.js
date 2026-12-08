// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { exportTrimEnd, sourceSeconds, splitClip, trimStartBy, trimEndBy } from "../src/utils/clipTiming.js";
import { timelineReducer, makeInitialState } from "../src/reducers/timelineReducer.js";

// The export's trimEnd before this fix (EditorV2.jsx buildRenderRequest).
const oldExportTrimEnd = (clip) => clip.trimStart + (clip.sourceDuration ?? (clip.trimEnd - clip.trimStart)) || null;

// Source range the export plays: [trimStart, trimEnd], in source seconds.
const exported = (c) => [c.trimStart, exportTrimEnd(c)];
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);

// A 12s clip as importFromScenes makes it, optionally sped up the way
// SPEED_CLIP does it.
function clip12(speed = 1, extra = {}) {
  return { id: "c1", startTime: 0, trimStart: 0, trimEnd: 12 / speed, duration: 12 / speed, speed, sourceDuration: 12, ...extra };
}

function stateWith(clip) {
  const s = makeInitialState();
  return { ...s, tracks: s.tracks.map((t) => (t.key === "video" ? { ...t, clips: [clip] } : t)) };
}
const videoClips = (s) => s.tracks.find((t) => t.key === "video").clips.slice().sort((a, b) => a.startTime - b.startTime);

test("untouched clips export exactly as before, at 1x, 0.5x and 2x", () => {
  const cases = [
    clip12(1), clip12(0.5), clip12(2), clip12(0.3),
    clip12(1, { trimStart: 3, trimEnd: 15, sourceDuration: 12 }), // trimmed when imported from the scene
    { id: "x", startTime: 0, trimStart: 0, trimEnd: 5, duration: 5, speed: 1 }, // no sourceDuration (older clip)
    { id: "y", startTime: 0, trimStart: 0, trimEnd: 0, duration: 0, speed: 1, sourceDuration: 0 }, // -> null, as before
  ];
  for (const c of cases) assert.equal(exportTrimEnd(c), oldExportTrimEnd(c), JSON.stringify(c));
});

test("speed changed through the reducer on an untrimmed clip: export unchanged", () => {
  for (const speed of [0.5, 2, 1.5, 0.25]) {
    const s = timelineReducer(stateWith(clip12(1)), { type: "SPEED_CLIP", clipId: "c1", speed });
    const [c] = videoClips(s);
    assert.equal(exportTrimEnd(c), oldExportTrimEnd(c), `speed ${speed}`);
    assert.equal(exportTrimEnd(c), 12);
  }
});

test("split at 1x: each half plays its own part of the source", () => {
  const [l, r] = splitClip(clip12(1), 4, "c2");
  assert.deepEqual(exported(l), [0, 4]);
  assert.deepEqual(exported(r), [4, 12]);
  assert.equal(r.startTime, 4);
  // the old split copied sourceDuration 12 into both halves, so the old
  // export played the left half to 12s
  assert.equal(l.sourceDuration, 4);
  assert.equal(oldExportTrimEnd({ ...l, sourceDuration: 12 }), 12);
});

test("split at 2x and 0.5x: the right half starts where the left half stops in the source", () => {
  // 2x: 12s of source fills 6s of timeline; cut at 2s on the timeline = 4s of source
  let [l, r] = splitClip(clip12(2), 2, "c2");
  assert.deepEqual(exported(l), [0, 4]);
  assert.deepEqual(exported(r), [4, 12]);
  near(r.trimEnd - r.trimStart, 4, "right half timeline length");
  // 0.5x: 12s of source fills 24s of timeline; cut at 8s = 4s of source
  [l, r] = splitClip(clip12(0.5), 8, "c2");
  assert.deepEqual(exported(l), [0, 4]);
  assert.deepEqual(exported(r), [4, 12]);
  near(r.trimEnd - r.trimStart, 16, "right half timeline length");
});

test("split guard unchanged: no piece of 0.1s or less", () => {
  assert.equal(splitClip(clip12(1), 0.1, "c2"), null);
  assert.equal(splitClip(clip12(1), 11.95, "c2"), null);
  assert.ok(splitClip(clip12(1), 11.85, "c2"));
});

test("end trim at 1x, 2x, 0.5x", () => {
  for (const speed of [1, 2, 0.5]) {
    const c = clip12(speed);
    const t = trimEndBy(c, -1); // 1s off the end of the timeline
    const s = timelineReducer(stateWith(c), { type: "TRIM_CLIP", clipId: "c1", ...t });
    const [after] = videoClips(s);
    near(exportTrimEnd(after), 12 - speed, `speed ${speed}`);
    near(sourceSeconds(after), 12 - speed, `speed ${speed} sourceDuration`);
  }
});

test("start trim at 1x, 2x, 0.5x: source start moves by dx * speed, the end stays put", () => {
  for (const speed of [1, 2, 0.5]) {
    const c = clip12(speed);
    const t = trimStartBy(c, 1); // 1s off the start of the timeline
    near(t.shift, 1, "timeline shift");
    near(t.trimStart, speed, `speed ${speed} trimStart`);
    const s = timelineReducer(stateWith(c), { type: "TRIM_CLIP", clipId: "c1", trimStart: t.trimStart, trimEnd: t.trimEnd });
    const [after] = videoClips(s);
    near(exportTrimEnd(after), 12, `speed ${speed} source end`);
    near(after.trimEnd - after.trimStart, 12 / speed - 1, `speed ${speed} timeline length`);
  }
  // 1x matches the old handler exactly: trimStart + dx, trimEnd untouched
  assert.deepEqual(trimStartBy(clip12(1), 2.5), { trimStart: 2.5, trimEnd: 12, shift: 2.5 });
  // clamps: not before the source start, not shorter than 0.1s
  assert.equal(trimStartBy(clip12(1, { trimStart: 1, trimEnd: 13 }), -5).trimStart, 0);
  near(trimStartBy(clip12(1), 50).trimStart, 11.9, "max trim in");
  assert.equal(trimEndBy(clip12(1), -50).trimEnd, 0.1);
});

test("the live repro: 3 parts trimmed to 0-4, 4-8, 9-11 export exactly those ranges", () => {
  let s = stateWith(clip12(1));
  s = timelineReducer(s, { type: "SPLIT_CLIP", clipId: "c1", atTime: 4 });
  const mid = videoClips(s)[1];
  s = timelineReducer(s, { type: "SPLIT_CLIP", clipId: mid.id, atTime: 8 });
  const last = videoClips(s)[2];
  const t = trimStartBy(last, 1);
  s = timelineReducer(s, { type: "TRIM_CLIP", clipId: last.id, trimStart: t.trimStart, trimEnd: t.trimEnd });
  const last2 = videoClips(s)[2];
  const e = trimEndBy(last2, -1);
  s = timelineReducer(s, { type: "TRIM_CLIP", clipId: last2.id, ...e });
  assert.deepEqual(videoClips(s).map(exported), [[0, 4], [4, 8], [9, 11]]);
});

test("reels saved before the fix (stale sourceDuration on split parts) export their trims", () => {
  // exactly what the live test saved: every part carried sourceDuration 12
  const parts = [
    { trimStart: 0, trimEnd: 4.025, speed: 1, sourceDuration: 12 },
    { trimStart: 4.025, trimEnd: 8.025, speed: 1, sourceDuration: 12 },
    { trimStart: 9.025, trimEnd: 11, speed: 1, sourceDuration: 12 },
  ];
  assert.deepEqual(parts.map((p) => oldExportTrimEnd(p)), [12, 16.025, 21.025]);
  assert.deepEqual(parts.map(exportTrimEnd), [4.025, 8.025, 11]);
});

test("speed change after a split keeps the piece's own length (used to grow back to the whole clip)", () => {
  let s = stateWith(clip12(1));
  s = timelineReducer(s, { type: "SPLIT_CLIP", clipId: "c1", atTime: 4 });
  const [left] = videoClips(s);
  s = timelineReducer(s, { type: "SPEED_CLIP", clipId: left.id, speed: 2 });
  const [l2] = videoClips(s);
  near(l2.trimEnd - l2.trimStart, 2, "4s of source at 2x = 2s on the timeline");
  assert.deepEqual(exported(l2), [0, 4]);
  // same for a stale part from an old reel
  const stale = { id: "c1", startTime: 0, trimStart: 4, trimEnd: 8, duration: 4, speed: 1, sourceDuration: 12 };
  const [sp] = videoClips(timelineReducer(stateWith(stale), { type: "SPEED_CLIP", clipId: "c1", speed: 0.5 }));
  near(sp.trimEnd - sp.trimStart, 8, "4s of source at 0.5x = 8s");
  assert.deepEqual(exported(sp), [4, 8]);
});

test("speed ramp: the segments together play the clip's source exactly once", () => {
  for (const preset of ["ramp-up", "ramp-down", "bullet-time"]) {
    let s = stateWith(clip12(1));
    s = timelineReducer(s, { type: "SPEED_RAMP_PRESET", clipId: "c1", preset });
    const ranges = videoClips(s).map(exported);
    near(ranges[0][0], 0, `${preset} start`);
    near(ranges[ranges.length - 1][1], 12, `${preset} end`);
    for (let i = 1; i < ranges.length; i++) near(ranges[i][0], ranges[i - 1][1], `${preset} seam ${i}`);
  }
});

test("slow-mo region: only the region slows down, the source stays continuous", () => {
  let s = stateWith(clip12(1));
  s = timelineReducer(s, { type: "SLOW_MO_REGION", loopIn: 4, loopOut: 6 });
  const cs = videoClips(s);
  assert.deepEqual(cs.map((c) => c.speed), [1, 0.5, 1]);
  assert.deepEqual(cs.map(exported), [[0, 4], [4, 6], [6, 12]]);
  near(cs[1].trimEnd - cs[1].trimStart, 4, "2s of source at 0.5x = 4s");
});
