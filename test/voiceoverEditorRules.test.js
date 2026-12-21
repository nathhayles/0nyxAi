import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { importFromScenes, timelineReducer } from "../src/reducers/timelineReducer.js";

// Editor rules that keep the preview and the export the same: a voice never starts before its scene and always starts inside
// it; a lip-synced scene's voice cannot be moved, trimmed or split (the export ignores trim/offset for it). The editor does NOT
// extend a scene for a voice that runs past its end (the export does, holding the last frame): see TASKS.md. Real reducer.
const scene = (id, over = {}) => ({ id, duration: 12, mediaUrl: `m${id}.mp4`, mediaType: "video", narration: "x", voiceoverUrl: `v${id}.mp3`, voiceoverDuration: 6, ...over });
const track = (st, key) => st.tracks.find((t) => t.key === key);
const vids = (st) => track(st, "video").clips;
const vos = (st) => track(st, "voiceover").clips;
const mk = (scenes) => importFromScenes(scenes, "", "");
const sceneEnd = (st, sceneId) => { const g = vids(st).filter((c) => c.sceneId === sceneId); const l = g[g.length - 1]; return l.startTime + (l.trimEnd - l.trimStart); };
const near = (a, b) => Math.abs(a - b) < 1e-6;

describe("a voice cannot start before its scene", () => {
  test("moving a voice before the scene start puts it at the scene start", () => {
    const st = mk([scene("s1"), scene("s2")]);
    const s2 = vids(st).find((c) => c.sceneId === "s2");
    const vo2 = vos(st).find((c) => c.sceneId === "s2");
    const out = timelineReducer(st, { type: "MOVE_CLIP", clipId: vo2.id, startTime: s2.startTime - 3 });
    assert.ok(near(vos(out).find((c) => c.id === vo2.id).startTime, s2.startTime));
  });
  test("moving a voice inside its scene is untouched", () => {
    const st = mk([scene("s1")]);
    const out = timelineReducer(st, { type: "MOVE_CLIP", clipId: vos(st)[0].id, startTime: 1.2 });
    assert.ok(near(vos(out)[0].startTime, 1.2));
  });
  test("a voice cannot be dropped entirely past the end of its scene: its start stays inside", () => {
    const st = mk([scene("s1"), scene("s2")]);
    const out = timelineReducer(st, { type: "MOVE_CLIP", clipId: vos(st)[0].id, startTime: 99 });
    assert.ok(vos(out)[0].startTime < sceneEnd(st, "s1"));
  });
  test("other tracks' clips are not clamped", () => {
    const st = mk([scene("s1")]);
    const v = vids(st)[0];
    const out = timelineReducer(st, { type: "MOVE_CLIP", clipId: v.id, startTime: 0 });
    assert.equal(vids(out)[0].startTime, 0);
  });
});

describe("lip-synced scenes: the voice cannot be moved, trimmed or split", () => {
  const lip = () => mk([scene("s1", { lipSynced: true }), scene("s2")]);
  test("the voice clip of a lip-synced scene is flagged when the timeline is built from the scenes", () => {
    const st = lip();
    assert.equal(vos(st).find((c) => c.sceneId === "s1").lipSynced, true);
    assert.ok(!vos(st).find((c) => c.sceneId === "s2").lipSynced);
  });
  test("MOVE_CLIP, TRIM_CLIP and SPLIT_CLIP on it leave the state exactly as it was", () => {
    const st = lip(); const vo = vos(st).find((c) => c.sceneId === "s1");
    assert.equal(timelineReducer(st, { type: "MOVE_CLIP", clipId: vo.id, startTime: 3 }), st);
    assert.equal(timelineReducer(st, { type: "TRIM_CLIP", clipId: vo.id, trimStart: 1, trimEnd: 4 }), st);
    assert.equal(timelineReducer(st, { type: "SPLIT_CLIP", clipId: vo.id, atTime: vo.startTime + 2 }), st);
  });
  test("the same actions still work on a normal scene's voice", () => {
    const st = lip(); const vo = vos(st).find((c) => c.sceneId === "s2");
    assert.notEqual(timelineReducer(st, { type: "TRIM_CLIP", clipId: vo.id, trimStart: 1, trimEnd: 4 }), st);
  });
});
