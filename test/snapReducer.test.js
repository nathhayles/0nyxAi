import { test } from "node:test";
import assert from "node:assert/strict";
import { timelineReducer, makeInitialState, makeClip } from "../src/reducers/timelineReducer.js";

function stateWith() {
  const s = makeInitialState();
  const track = (key) => s.tracks.find((t) => t.key === key);
  track("video").clips.push(
    makeClip({ id: "v1", trackKey: "video", sceneId: "s1", startTime: 0, duration: 5, trimStart: 0, trimEnd: 5, sourceDuration: 5, speed: 1, src: "a.mp4" }),
    makeClip({ id: "v2", trackKey: "video", sceneId: "s2", startTime: 5, duration: 5, trimStart: 1, trimEnd: 6, sourceDuration: 10, speed: 2, src: "b.mp4" }),
  );
  track("voiceover").clips.push(
    makeClip({ id: "o1", trackKey: "voiceover", type: "audio", sceneId: "s1", startTime: 0.15, duration: 3, trimStart: 0, trimEnd: 3, src: "o1.mp3" }),
    makeClip({ id: "o2", trackKey: "voiceover", type: "audio", sceneId: "s2", startTime: 5.15, duration: 3, trimStart: 0, trimEnd: 3, src: "o2.mp3" }),
  );
  track("music").clips.push(makeClip({ id: "m1", trackKey: "music", type: "audio", startTime: 2, duration: 30, trimStart: 0, trimEnd: 30, src: "m.mp3" }));
  track("sfx").clips.push(makeClip({ id: "x1", trackKey: "sfx", type: "audio", startTime: 6, duration: 1, trimStart: 0, trimEnd: 1, src: "x.mp3" }));
  return s;
}
const find = (s, key, id) => s.tracks.find((t) => t.key === key).clips.find((c) => c.id === id);

test("SNAP_CUTS_TO_BEAT rewrites the scenes the way a trim does, in one step", () => {
  const s = stateWith();
  const out = timelineReducer(s, { type: "SNAP_CUTS_TO_BEAT", changes: [{ clipId: "v1", startTime: 0, length: 4.3 }, { clipId: "v2", startTime: 4.3, length: 5.7 }] });
  const v1 = find(out, "video", "v1"), v2 = find(out, "video", "v2");
  assert.equal(v1.startTime, 0); assert.equal(v1.trimEnd, 4.3); assert.equal(v1.duration, 4.3); assert.equal(v1.sourceDuration, 4.3);
  assert.equal(v2.startTime, 4.3); assert.equal(v2.trimStart, 1); assert.ok(Math.abs(v2.trimEnd - 6.7) < 1e-9); assert.ok(Math.abs(v2.sourceDuration - 11.4) < 1e-9); assert.equal(v2.duration, 5.7);
});

test("voiceovers follow their scene's new start (0.15 s in); the music and SFX stay where they are", () => {
  const s = stateWith();
  const out = timelineReducer(s, { type: "SNAP_CUTS_TO_BEAT", changes: [{ clipId: "v1", startTime: 0, length: 4.3 }, { clipId: "v2", startTime: 4.3, length: 5.7 }] });
  assert.ok(Math.abs(find(out, "voiceover", "o2").startTime - 4.45) < 1e-9);
  assert.equal(find(out, "voiceover", "o1").startTime, 0.15);
  assert.equal(find(out, "voiceover", "o2").trimEnd, 3, "the voiceover itself is never trimmed");
  assert.deepEqual(find(out, "music", "m1"), find(s, "music", "m1"));
  assert.deepEqual(find(out, "sfx", "x1"), find(s, "sfx", "x1"));
});

test("only scene clips on the video track are touched; unknown ids and other tracks are ignored", () => {
  const s = stateWith();
  const out = timelineReducer(s, { type: "SNAP_CUTS_TO_BEAT", changes: [{ clipId: "m1", startTime: 0, length: 1 }, { clipId: "nope", startTime: 0, length: 1 }] });
  assert.deepEqual(out.tracks.map((t) => t.clips), s.tracks.map((t) => t.clips));
});

test("an empty or missing change list leaves the state as it was", () => {
  const s = stateWith();
  assert.equal(timelineReducer(s, { type: "SNAP_CUTS_TO_BEAT", changes: [] }), s);
  assert.equal(timelineReducer(s, { type: "SNAP_CUTS_TO_BEAT" }), s);
});

test("the input state is not mutated", () => {
  const s = stateWith(); const before = JSON.stringify(s);
  timelineReducer(s, { type: "SNAP_CUTS_TO_BEAT", changes: [{ clipId: "v1", startTime: 0, length: 4.3 }] });
  assert.equal(JSON.stringify(s), before);
});
