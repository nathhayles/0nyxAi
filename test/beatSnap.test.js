import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { gridTimes, planSnap, BEAT_STEPS, DEFAULT_STEP, applyPlanToClips, buildSnapInputs } from "../src/utils/beatSnap.js";

const clip = (id, startTime, len, extra = {}) => ({ id, sceneId: id, startTime, trimStart: 0, trimEnd: len, speed: 1, kind: "video", ...extra });
const lens = (r, clips) => { const by = Object.fromEntries(r.changes.map((c) => [c.clipId, c])); return clips.map((c) => by[c.id]?.length ?? (c.trimEnd - c.trimStart)); };
const starts = (r, clips) => { const by = Object.fromEntries(r.changes.map((c) => [c.clipId, c])); return clips.map((c) => by[c.id]?.startTime ?? c.startTime); };
const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const every = (step, from = 0.3, to = 60) => { const g = []; for (let t = from; t < to; t += step) g.push(+t.toFixed(6)); return g; };
const big = { A: 99, B: 99, C: 99, D: 99 }; // plenty of source for videos

describe("beat grid on the timeline", () => {
  const beats = Array.from({ length: 40 }, (_, i) => +(0.5 + i * 0.5).toFixed(3)); // 0.5, 1.0, 1.5 ...
  test("steps are 1, 2, 4 (default) and 8", () => { assert.deepEqual(BEAT_STEPS, [1, 2, 4, 8]); assert.equal(DEFAULT_STEP, 4); });
  test("music at the start of the video and the file: beats map 1:1, every N from the first", () => {
    const g = gridTimes({ beats, music: { startTime: 0, trimStart: 0, trimEnd: 20 }, everyN: 4 });
    assert.deepEqual(g.slice(0, 4), [0.5, 2.5, 4.5, 6.5]);
  });
  test("a music clip that starts later on the timeline shifts the whole grid", () => {
    const g = gridTimes({ beats, music: { startTime: 2, trimStart: 0, trimEnd: 20 }, everyN: 4 });
    assert.deepEqual(g.slice(0, 3), [2.5, 4.5, 6.5]);
  });
  test("a trimmed music clip: only beats inside the trim, mapped from the trim point", () => {
    const g = gridTimes({ beats, music: { startTime: 1, trimStart: 3, trimEnd: 9 }, everyN: 1 });
    assert.ok(g.every((t) => t >= 1 - 1e-9 && t <= 1 + 6 + 1e-9), JSON.stringify(g));
    assert.ok(close(g[0], 1 + (3 - 3)) || close(g[0], 1 + (3.5 - 3)), JSON.stringify(g)); // first beat at/after the trim point
    assert.equal(g.length, 13); // beats 3.0 .. 9.0 inclusive at 0.5 spacing
    assert.ok(close(g[g.length - 1], 7));
  });
  test("every 1, 2, 4, 8 beats thins the grid", () => {
    const n = (everyN) => gridTimes({ beats, music: { startTime: 0, trimStart: 0, trimEnd: 20 }, everyN }).length;
    assert.equal(n(1), 40); assert.equal(n(2), 20); assert.equal(n(4), 10); assert.equal(n(8), 5);
  });
  test("phase picks which beat counts as the first (nudge by whole beats)", () => {
    const a = gridTimes({ beats, music: { startTime: 0, trimStart: 0, trimEnd: 20 }, everyN: 4, phase: 0 });
    const b = gridTimes({ beats, music: { startTime: 0, trimStart: 0, trimEnd: 20 }, everyN: 4, phase: 1 });
    assert.ok(close(b[0] - a[0], 0.5));
    const wrapped = gridTimes({ beats, music: { startTime: 0, trimStart: 0, trimEnd: 20 }, everyN: 4, phase: 5 }); // 5 mod 4 = 1
    assert.deepEqual(wrapped, b);
  });
  test("nudge (seconds) shifts every line, either way", () => {
    const base = gridTimes({ beats, music: { startTime: 0, trimStart: 0, trimEnd: 20 }, everyN: 2 });
    const late = gridTimes({ beats, music: { startTime: 0, trimStart: 0, trimEnd: 20 }, everyN: 2, nudge: 0.07 });
    const early = gridTimes({ beats, music: { startTime: 0, trimStart: 0, trimEnd: 20 }, everyN: 2, nudge: -0.07 });
    base.forEach((t, i) => { assert.ok(close(late[i], t + 0.07)); assert.ok(close(early[i], t - 0.07)); });
  });
  test("no music, no beats or junk input give an empty grid", () => {
    assert.deepEqual(gridTimes({ beats: [], music: { startTime: 0, trimStart: 0, trimEnd: 5 }, everyN: 4 }), []);
    assert.deepEqual(gridTimes({ beats, music: null, everyN: 4 }), []);
    assert.deepEqual(gridTimes({ beats: null, music: { startTime: 0, trimStart: 0, trimEnd: 5 }, everyN: 4 }), []);
  });
});

describe("snapping existing cuts to the nearest grid line", () => {
  test("every cut moves to the nearest line; scene count, order and the total length stay the same", () => {
    const clips = [clip("A", 0, 5), clip("B", 5, 5), clip("C", 10, 5)];
    const r = planSnap({ clips, grid: every(2), sourceLengths: big });   // lines at 0.3, 2.3, 4.3, 6.3 ... 10.3
    assert.deepEqual(r.cuts.map((c) => [c.fromTime, +c.toTime.toFixed(3), c.status]), [[5, 4.3, "snapped"], [10, 10.3, "snapped"]]);
    assert.deepEqual(lens(r, clips).map((x) => +x.toFixed(3)), [4.3, 6, 4.7]);
    assert.deepEqual(starts(r, clips).map((x) => +x.toFixed(3)), [0, 4.3, 10.3]);
    assert.ok(close(starts(r, clips)[2] + lens(r, clips)[2], 15), "the end of the last scene must not move");
    assert.equal(r.summary.snapped, 2);
  });
  test("clips are rewritten the way the timeline stores them: trimEnd = trimStart + length, sourceDuration = length * speed", () => {
    const clips = [clip("A", 0, 5, { trimStart: 2, trimEnd: 7, speed: 2 }), clip("B", 5, 5)];
    const r = planSnap({ clips, grid: every(2), sourceLengths: { A: 40, B: 40 } });
    const a = r.changes.find((c) => c.clipId === "A");
    assert.ok(a);
    assert.ok(close(a.length, 4.3));
    const out = applyPlanToClips(clips, r);
    assert.ok(close(out[0].trimEnd, 2 + 4.3));
    assert.ok(close(out[0].sourceDuration, 4.3 * 2));
    assert.ok(close(out[0].duration, 4.3));
    assert.equal(out[0].trimStart, 2);
    assert.ok(close(out[1].startTime, 4.3));
  });
  test("a cut already on a line stays put and is reported as aligned", () => {
    const clips = [clip("A", 0, 4.3), clip("B", 4.3, 5)];
    const r = planSnap({ clips, grid: every(2), sourceLengths: big });
    assert.equal(r.cuts[0].status, "aligned");
    assert.deepEqual(r.changes, []);
  });
  test("a single scene has no cuts and nothing changes", () => {
    const r = planSnap({ clips: [clip("A", 0, 8)], grid: every(2), sourceLengths: big });
    assert.deepEqual(r.cuts, []); assert.deepEqual(r.changes, []);
  });
  test("no grid, no change", () => {
    const clips = [clip("A", 0, 5), clip("B", 5, 5)];
    const r = planSnap({ clips, grid: [], sourceLengths: big });
    assert.deepEqual(r.changes, []);
    assert.equal(r.cuts[0].status, "flagged");
  });
  test("scenes given out of order are handled in time order", () => {
    const clips = [clip("B", 5, 5), clip("A", 0, 5)];
    const r = planSnap({ clips, grid: every(2), sourceLengths: big });
    assert.equal(r.cuts.length, 1);
    assert.equal(r.cuts[0].leftId, "A"); assert.equal(r.cuts[0].rightId, "B");
  });
});

describe("scenes that cannot snap are flagged and left alone", () => {
  test("a video is never stretched past its source: the cut that would need it stays", () => {
    // cut at 5; the nearest line is 5.3 (+0.3), which would make A 5.3 s long, but A's file is only 5.2 s
    const clips = [clip("A", 0, 5), clip("B", 5, 5)];
    const r = planSnap({ clips, grid: every(2, 1.3), sourceLengths: { A: 5.2, B: 40 } }); // lines 1.3, 3.3, 5.3 ...
    assert.equal(r.cuts[0].status, "flagged");
    assert.match(r.cuts[0].reason, /source|stretch|longer/i);
    assert.deepEqual(r.changes, []);
  });
  test("with the room available the same cut snaps; the limit is trimStart + length x speed <= the file", () => {
    const clips = [clip("A", 0, 5), clip("B", 5, 5)];
    assert.equal(planSnap({ clips, grid: every(2, 1.3), sourceLengths: { A: 5.3, B: 40 } }).cuts[0].status, "snapped");
    // trimStart 1, speed 2: 4.5 s on the timeline uses 9 s of source -> exactly the 10 s file; 5.3 s would need 10.6 + 1
    const fast = [clip("A", 0, 5, { trimStart: 1, trimEnd: 6, speed: 2 }), clip("B", 5, 5)];
    assert.equal(planSnap({ clips: fast, grid: every(2, 1.3), sourceLengths: { A: 10, B: 40 } }).cuts[0].status, "flagged");
  });
  test("an unknown source length means a video cannot be made longer; moving a cut always lengthens one side", () => {
    const clips = [clip("A", 0, 5), clip("B", 5, 5)];
    assert.equal(planSnap({ clips, grid: every(2, 1.3), sourceLengths: {} }).cuts[0].status, "flagged"); // A would have to grow
    assert.equal(planSnap({ clips, grid: every(2), sourceLengths: {} }).cuts[0].status, "flagged");      // B would have to grow
    // the side that grows is an image: fine, even with the video's length unknown
    const mixed = [clip("A", 0, 5), clip("B", 5, 5, { kind: "image" })];
    assert.equal(planSnap({ clips: mixed, grid: every(2), sourceLengths: {} }).cuts[0].status, "snapped");
  });
  test("an image can be stretched as far as it likes", () => {
    const clips = [clip("A", 0, 5, { kind: "image" }), clip("B", 5, 5, { kind: "image" })];
    const r = planSnap({ clips, grid: every(2, 1.3), sourceLengths: {} });
    assert.equal(r.cuts[0].status, "snapped");
  });
  test("voiceover is never cut off: a scene may not become shorter than its voiceover needs", () => {
    const clips = [clip("A", 0, 5), clip("B", 5, 5)];
    const r = planSnap({ clips, grid: every(2), sourceLengths: big, voiceMin: { A: 4.5 } }); // 5 -> 4.3 would cut A's voiceover
    assert.equal(r.cuts[0].status, "flagged");
    assert.match(r.cuts[0].reason, /voiceover/i);
    assert.deepEqual(r.changes, []);
    const ok = planSnap({ clips, grid: every(2), sourceLengths: big, voiceMin: { A: 4.2 } });
    assert.equal(ok.cuts[0].status, "snapped");
  });
  test("the voiceover rule also protects the scene whose START moves later", () => {
    const clips = [clip("A", 0, 5), clip("B", 5, 5)];
    const r = planSnap({ clips, grid: every(2, 1.7), sourceLengths: big, voiceMin: { B: 4.9 } }); // line 5.7 -> B 4.3 s
    assert.equal(r.cuts[0].status, "flagged");
    assert.match(r.cuts[0].reason, /voiceover/i);
  });
  test("a locked scene (lip-synced, avatar) never changes length, so neither cut next to it moves", () => {
    const clips = [clip("A", 0, 5), clip("B", 5, 5), clip("C", 10, 5)];
    const r = planSnap({ clips, grid: every(2), sourceLengths: big, locked: { B: "lip-synced scene" } });
    assert.deepEqual(r.cuts.map((c) => c.status), ["flagged", "flagged"]);
    assert.match(r.cuts[0].reason, /lip-synced/);
    assert.deepEqual(r.changes, []);
  });
  test("a scene cannot become shorter than the minimum length", () => {
    const clips = [clip("A", 0, 0.9), clip("B", 0.9, 5)];
    const r = planSnap({ clips, grid: [0.3], sourceLengths: big, minLength: 0.5 }); // line 0.3 leaves A 0.3 s
    assert.equal(r.cuts[0].status, "flagged");
  });
  test("a cut far from any line (before the music starts or after it ends) is flagged", () => {
    const clips = [clip("A", 0, 5), clip("B", 5, 5), clip("C", 10, 20)];
    const r = planSnap({ clips, grid: [1.1, 3.1, 5.1, 7.1], sourceLengths: big }); // music grid ends at 7.1; the cut at 10 is 2.9 s past it (> one interval)
    assert.equal(r.cuts[0].status, "snapped");
    assert.equal(r.cuts[1].status, "flagged");
    assert.match(r.cuts[1].reason, /music/i);
  });
  test("two cuts that want the same line: the first takes it, the second is flagged", () => {
    const clips = [clip("A", 0, 4.9), clip("B", 4.9, 0.6), clip("C", 5.5, 5)];
    const r = planSnap({ clips, grid: [5.2, 9.2], sourceLengths: big, minLength: 0.2 });
    assert.equal(r.cuts[0].status, "snapped");
    assert.equal(r.cuts[1].status, "flagged");
  });
  test("a gap between scenes: that cut is flagged, the others are unaffected", () => {
    const clips = [clip("A", 0, 5), clip("B", 6, 4), clip("C", 10, 5)];
    const r = planSnap({ clips, grid: every(2), sourceLengths: big });
    assert.equal(r.cuts[0].status, "flagged");
    assert.match(r.cuts[0].reason, /gap/i);
    assert.equal(r.cuts[1].status, "snapped");
  });
  test("a flagged cut leaves BOTH scenes exactly as they were", () => {
    const clips = [clip("A", 0, 5), clip("B", 5, 5), clip("C", 10, 5)];
    const r = planSnap({ clips, grid: every(2), sourceLengths: big, voiceMin: { A: 4.9 } });
    assert.equal(r.cuts[0].status, "flagged");
    assert.equal(r.cuts[1].status, "snapped");
    assert.ok(close(starts(r, clips)[1], 5));      // B still starts where it did
    assert.ok(close(lens(r, clips)[0], 5));         // A unchanged
  });
});

describe("invariants over many random reels", () => {
  test("count, contiguity, total length, minimum length, voiceover room, source room, and flagged cuts staying put", () => {
    let seed = 99;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) & 0x7fffffff) / 0x7fffffff;
    for (let round = 0; round < 400; round++) {
      const n = 1 + Math.floor(rnd() * 7);
      let t = 0; const clips = []; const sourceLengths = {}, voiceMin = {}, locked = {};
      for (let i = 0; i < n; i++) {
        const len = 0.8 + rnd() * 6;
        const id = `c${i}`;
        const kind = rnd() < 0.25 ? "image" : "video";
        clips.push({ id, sceneId: id, startTime: t, trimStart: rnd() < 0.3 ? rnd() * 2 : 0, trimEnd: 0, speed: [0.5, 1, 1, 2][Math.floor(rnd() * 4)], kind });
        const c = clips[i]; c.trimEnd = c.trimStart + len;
        if (kind === "video") sourceLengths[id] = rnd() < 0.2 ? null : c.trimStart + len * c.speed + rnd() * 3 * c.speed;
        if (rnd() < 0.3) voiceMin[id] = 0.15 + len * (0.4 + rnd() * 0.6);
        if (rnd() < 0.1) locked[id] = "lip-synced scene";
        t += len;
      }
      const bpm = 70 + rnd() * 90, step = [1, 2, 4, 8][Math.floor(rnd() * 4)], first = rnd();
      const grid = []; for (let g = first; g < t + 4; g += (60 / bpm) * step) grid.push(g);
      const r = planSnap({ clips, grid, sourceLengths, voiceMin, locked });
      const out = applyPlanToClips(clips, r);
      assert.equal(out.length, n);
      assert.ok(close(out[0].startTime, 0));
      for (let i = 0; i < n; i++) {
        const len = out[i].trimEnd - out[i].trimStart;
        const orig = clips[i].trimEnd - clips[i].trimStart;
        if (i + 1 < n) assert.ok(close(out[i + 1].startTime, out[i].startTime + len, 1e-6), `round ${round}: gap/overlap after clip ${i}`);
        assert.ok(len >= Math.min(0.5, orig) - 1e-6, `round ${round}: clip ${i} too short (${len})`);
        if (voiceMin[out[i].id] != null) assert.ok(len >= Math.min(voiceMin[out[i].id], orig) - 1e-6, `round ${round}: voiceover cut on ${i}`);
        if (out[i].kind === "video" && len > orig + 1e-6) {
          const room = sourceLengths[out[i].id];
          assert.ok(room != null && out[i].trimStart + len * out[i].speed <= room + 1e-6, `round ${round}: clip ${i} stretched past its source`);
        }
        if (locked[out[i].id]) assert.ok(close(len, orig), `round ${round}: locked clip changed`);
      }
      const end = out[n - 1].startTime + (out[n - 1].trimEnd - out[n - 1].trimStart);
      assert.ok(close(end, t, 1e-6), `round ${round}: total length moved`);
      r.cuts.filter((c) => c.status === "flagged").forEach((c) => assert.ok(close(c.toTime, c.fromTime)));
    }
  });
});

describe("reading the editor state", () => {
  const state = (extra = {}) => ({ tracks: [
    { key: "video", clips: [
      { id: "v2", sceneId: "s2", startTime: 5, trimStart: 0, trimEnd: 5, speed: 1, src: "https://x/b.mp4" },
      { id: "v1", sceneId: "s1", startTime: 0, trimStart: 1, trimEnd: 6, speed: 2, src: "https://x/a.mp4" },
      { id: "v3", sceneId: "s3", startTime: 10, trimStart: 0, trimEnd: 4, speed: 1, src: "https://x/c.jpg?x=1" },
    ] },
    { key: "voiceover", clips: [{ id: "o1", sceneId: "s1", startTime: 0.15, trimStart: 0, trimEnd: 3.2 }, { id: "o2", sceneId: "s2", startTime: 5.15, trimStart: 0, trimEnd: 2 }] },
    { key: "music", clips: [{ id: "m", src: "https://x/m.mp3", label: "Track", startTime: 1, trimStart: 4, trimEnd: 24 }] },
    { key: "avatar", clips: extra.avatar ? [{ id: "a", sceneId: "s2" }] : [] },
  ] });
  test("scenes in time order, images recognised, voiceover room = 0.15 s + its length", () => {
    const r = buildSnapInputs({ timelineState: state(), scenes: [] });
    assert.deepEqual(r.clips.map((c) => [c.id, c.kind, c.number]), [["v1", "video", 1], ["v2", "video", 2], ["v3", "image", 3]]);
    assert.ok(Math.abs(r.voiceMin.v1 - 3.35) < 1e-9 && Math.abs(r.voiceMin.v2 - 2.15) < 1e-9);
    assert.equal(r.voiceMin.v3, undefined);
  });
  test("the music clip's placement is passed through", () => {
    assert.deepEqual(buildSnapInputs({ timelineState: state(), scenes: [] }).music, { src: "https://x/m.mp3", label: "Track", startTime: 1, trimStart: 4, trimEnd: 24 });
    assert.equal(buildSnapInputs({ timelineState: { tracks: [{ key: "video", clips: [] }] }, scenes: [] }).music, null);
  });
  test("lip-synced and avatar scenes are locked", () => {
    const r = buildSnapInputs({ timelineState: state({ avatar: true }), scenes: [{ id: "s1", lipSynced: true }] });
    assert.equal(r.locked.v1, "lip-synced scene");
    assert.equal(r.locked.v2, "avatar scene");
    assert.equal(r.locked.v3, undefined);
  });
});

describe("wiring", () => {
  const read = async (p) => (await import("node:fs/promises")).readFile(new URL(p, import.meta.url), "utf8");
  test("the editor applies a snap with ONE dispatchWithHistory (one undo step) and hands the sheet its undo", async () => {
    const src = await read("../src/pages/EditorV2.jsx");
    assert.equal((src.match(/dispatchWithHistory\(\{ type: "SNAP_CUTS_TO_BEAT", changes \}\)/g) || []).length, 1);
    assert.match(src, /onUndo=\{undoTimeline\}/);
    assert.match(src, /import BeatSnapSheet from "\.\.\/components\/BeatSnapSheet\.jsx"/);
  });
  test("the toolbar button is only enabled with music and at least two scenes", async () => {
    const ed = await read("../src/pages/EditorV2.jsx");
    assert.match(ed, /canSnapToBeat=\{!!timelineState\.tracks\.find\(t => t\.key === "music"\)\?\.clips\?\.\[0\]\?\.src && \(timelineState\.tracks\.find\(t => t\.key === "video"\)\?\.clips\?\.length \|\| 0\) >= 2\}/);
    const seq = await read("../src/components/SequencerPanel.jsx");
    assert.match(seq, /disabled=\{!canSnapToBeat\}/);
  });
  test("the sheet never changes the timeline itself, and resets only when it opens", async () => {
    const src = await read("../src/components/BeatSnapSheet.jsx");
    assert.doesNotMatch(src, /dispatch/);
    assert.equal((src.match(/onApply\(/g) || []).length, 1);
    assert.match(src, /\}, \[open, gate\]\);/);
  });
});
