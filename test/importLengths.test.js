// Run with: npm test
// importFromScenes: a block's length and where the next block starts always
// agree, and the export is sent that same length. A video longer than its
// voice keeps its full length on new reels; when the scene does not record
// the video's length, the editor reads it from the file after import.
import { test } from "node:test";
import assert from "node:assert/strict";
import { importFromScenes, timelineReducer } from "../src/reducers/timelineReducer.js";
import { exportTrimEnd } from "../src/utils/clipTiming.js";
import { importedSceneLength, planLengthFromProbe } from "../src/utils/voiceGap.js";

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);
const video = (st) => st.tracks.find((t) => t.key === "video").clips;
const vo = (st) => st.tracks.find((t) => t.key === "voiceover").clips;
const span = (c) => c.trimEnd - c.trimStart;
const sc = (o) => ({ mediaUrl: "v.mp4", mediaType: "video", ...o });

// every block: field length == played span == the export's length, and the next block starts exactly where it ends
function assertAgree(st) {
  const clips = video(st);
  clips.forEach((c, i) => {
    near(c.duration, span(c), `${c.label} duration vs played span`);
    near(exportTrimEnd(c) - (c.trimStart || 0), span(c), `${c.label} export length`);
    if (clips[i + 1]) near(clips[i + 1].startTime, c.startTime + span(c), `${c.label} -> next start`);
  });
}

test("reported case: duration 6, trimEnd 5.7, voice 7.8 -> no gap, next block starts where this one ends", () => {
  const st = importFromScenes([
    sc({ id: "s1", duration: 6, trimEnd: 5.7, voiceoverUrl: "a.mp3", voiceoverDuration: 7.8 }),
    sc({ id: "s2", duration: 5 }),
  ]);
  assertAgree(st);
  near(span(video(st)[0]), 8.1, "S1 is voice + 0.3");
  near(video(st)[1].startTime, 8.1, "S2 start");
});

test("a trimmed scene with no voice: its block is the trimmed span, not the stale duration", () => {
  const st = importFromScenes([sc({ id: "s1", duration: 6, trimEnd: 5.7 }), sc({ id: "s2", duration: 5 })]);
  assertAgree(st);
  near(video(st)[1].startTime, 5.7, "S2 start");
});

test("every mix of scene shapes keeps length and next start in agreement", () => {
  const shapes = [
    { duration: 5 }, { duration: 6, trimEnd: 5.7 }, { duration: 6, trimStart: 1, trimEnd: 5.7 },
    { duration: 5, voiceoverUrl: "a.mp3", voiceoverDuration: 3 }, { duration: 6, trimEnd: 5.7, voiceoverUrl: "a.mp3", voiceoverDuration: 7.8 },
    { duration: 10, sourceDuration: 10, voiceoverUrl: "a.mp3", voiceoverDuration: 3 },
    { mediaType: "image", duration: 4, voiceoverUrl: "a.mp3", voiceoverDuration: 6 }, { mediaType: "image", duration: 4 },
  ];
  const st = importFromScenes(shapes.map((s, i) => sc({ id: "s" + i, ...s })));
  assertAgree(st);
  vo(st).forEach((v) => {
    const block = video(st).find((c) => c.sceneId === v.sceneId);
    assert.ok(v.startTime + span(v) <= block.startTime + span(block) + 1e-6, `voice for ${v.sceneId} fits inside its block`);
  });
});

test("a 10 s video with a 3 s voice keeps its full 10 s on a new reel", () => {
  const st = importFromScenes([sc({ id: "s1", duration: 10, sourceDuration: 10, voiceoverUrl: "a.mp3", voiceoverDuration: 3 }), sc({ id: "s2", duration: 5 })]);
  assertAgree(st);
  near(span(video(st)[0]), 10, "S1");
  near(video(st)[1].startTime, 10, "S2 start");
});

test("a trimmed video longer than its voice keeps the trimmed length; a still is voice + 0.3", () => {
  near(importedSceneLength(sc({ duration: 9, trimEnd: 6, voiceoverDuration: 3 })), 6, "trimmed 6 s video, 3 s voice");
  near(importedSceneLength({ mediaType: "image", duration: 9, voiceoverDuration: 3 }), 3.3, "still image");
  near(importedSceneLength(sc({ duration: 5, voiceoverDuration: 3 })), 3.3, "video of unknown length: voice + 0.3 until its file is read");
});

test("length unknown at import: the file is read afterwards and the block grows to the full video", () => {
  const scene = sc({ id: "s1", duration: 10, voiceoverUrl: "a.mp3", voiceoverDuration: 3 }); // no sourceDuration recorded
  let st = importFromScenes([scene, sc({ id: "s2", duration: 5 })]);
  near(span(video(st)[0]), 3.3, "before the probe");
  const plan = planLengthFromProbe(scene, 10, span(video(st)[0]));
  assert.deepEqual(plan, { duration: 10, sourceDuration: 10 });
  st = timelineReducer(st, { type: "RESIZE_CLIP_REFLOW", clipId: video(st)[0].id, changes: { duration: plan.duration, trimEnd: plan.duration, sourceDuration: plan.sourceDuration } });
  assertAgree(st);
  near(video(st)[1].startTime, 10, "S2 pulled to the end of S1");
  // nothing to do when the file is not longer, or could not be read
  assert.equal(planLengthFromProbe(scene, 3.0, 3.3), null);
  assert.equal(planLengthFromProbe(scene, null, 3.3), null);
  // a scene the user trimmed is never grown by the probe
  assert.equal(planLengthFromProbe(sc({ id: "t", trimEnd: 2, voiceoverDuration: 1 }), 10, 2), null);
});
