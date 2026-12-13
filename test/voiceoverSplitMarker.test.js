import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { importFromScenes, timelineReducer } from "../src/reducers/timelineReducer.js";
import { splitClip } from "../src/utils/clipTiming.js";
import { mergeVoiceoverSettings } from "../src/utils/timelineReload.js";
import { anchorVoiceoverClips } from "../src/utils/sceneAutoFit.js";

// The gap after the split-reload fix: split a voiceover, delete one half, reload -> the lone LEFT half is saved as
// {trimStart 0, trimEnd 4, duration 4}, which looks exactly like an untrimmed clip, so it reloaded as the full file.
// A marker set at split time (`splitFrom`, saved with the timeline like any other clip field) tells the reload that
// the clip's trim is real. Reels saved without the marker behave as before. Built from the REAL reducer.
const scene = (id, over = {}) => ({ id, duration: 12, mediaUrl: `m${id}.mp4`, mediaType: "video", narration: "x", voiceoverUrl: `v${id}.mp3`, voiceoverDuration: 10, ...over });
const SCENES = [scene("s1")];
const track = (state, key) => state.tracks.find((t) => t.key === key);
const voClips = (state) => track(state, "voiceover").clips;
const fresh = () => importFromScenes(SCENES, "", "");
const split = (state, atTime) => {
  const c = voClips(state).find((x) => x.startTime < atTime && atTime < x.startTime + (x.trimEnd - x.trimStart));
  return timelineReducer(state, { type: "SPLIT_CLIP", clipId: c.id, atTime });
};
const del = (state, id) => timelineReducer(state, { type: "DELETE_CLIP", clipId: id });
const trim = (state, id, trimStart, trimEnd) => timelineReducer(state, { type: "TRIM_CLIP", clipId: id, trimStart, trimEnd });
const save = (state) => JSON.parse(JSON.stringify(state));
function reload(saved, scenes = SCENES) {
  const base = importFromScenes(scenes, "", "");
  const savedVideo = track(saved, "video");
  const merged = base.tracks.map((t) => (t.key === "voiceover" ? mergeVoiceoverSettings(t, track(saved, "voiceover"), savedVideo) : t));
  return { ...base, tracks: anchorVoiceoverClips(merged.map((t) => (t.key === "video" ? track(saved, "video") : t))) };
}
const trims = (state) => voClips(state).map((c) => [c.trimStart, c.trimEnd]);
const stripMarker = (state) => { const s = save(state); for (const c of voClips(s)) delete c.splitFrom; return s; };

describe("the marker is set at split time, on voiceover clips only", () => {
  test("both halves of a split voiceover carry the same splitFrom (the original clip's id)", () => {
    const st = fresh();
    const orig = voClips(st)[0].id;
    const out = split(st, 4.15);
    const [l, r] = voClips(out);
    assert.equal(l.splitFrom, orig); assert.equal(r.splitFrom, orig);
  });
  test("splitting a piece again keeps the original group id", () => {
    const st = fresh(); const orig = voClips(st)[0].id;
    const out = split(split(st, 4.15), 7.15);
    assert.deepEqual(voClips(out).map((c) => c.splitFrom), [orig, orig, orig]);
  });
  test("splitClip itself: voiceover clips are marked, a video clip is not, and an unsplit clip has no marker", () => {
    const vo = { id: "c1", trackKey: "voiceover", startTime: 0, trimStart: 0, trimEnd: 10 };
    const [a, b] = splitClip(vo, 4, "c2");
    assert.equal(a.splitFrom, "c1"); assert.equal(b.splitFrom, "c1");
    const [v1, v2] = splitClip({ ...vo, id: "v", trackKey: "video" }, 4, "v2");
    assert.equal("splitFrom" in v1, false); assert.equal("splitFrom" in v2, false);
    assert.equal("splitFrom" in voClips(fresh())[0], false);
  });
});

describe("split, delete one half, reload", () => {
  test("delete the RIGHT half: the lone left half reloads as [0,4], not the full file", () => {
    const st = split(fresh(), 4.15);
    const out = reload(save(del(st, voClips(st)[1].id)));
    assert.deepEqual(trims(out), [[0, 4]]);
  });
  test("delete the LEFT half: the right half reloads as [4,10] (worked before, must keep working)", () => {
    const st = split(fresh(), 4.15);
    assert.deepEqual(trims(reload(save(del(st, voClips(st)[0].id)))), [[4, 10]]);
  });
  test("the lone half stays [0,4] through a second and third save and reload (the marker survives)", () => {
    const st = split(fresh(), 4.15);
    let cur = reload(save(del(st, voClips(st)[1].id)));
    cur = reload(save(cur)); assert.deepEqual(trims(cur), [[0, 4]]);
    cur = reload(save(cur)); assert.deepEqual(trims(cur), [[0, 4]]);
    assert.ok(voClips(cur)[0].splitFrom);
  });
  test("two splits, delete the middle piece: the two outer pieces come back", () => {
    const st = split(split(fresh(), 4.15), 7.15);
    const mid = voClips(st)[1].id;
    assert.deepEqual(trims(reload(save(del(st, mid)))), [[0, 4], [7, 10]]);
  });
  test("two splits, keep only the first piece: [0,4]", () => {
    let st = split(split(fresh(), 4.15), 7.15);
    const [, b, c] = voClips(st);
    st = del(del(st, b.id), c.id);
    assert.deepEqual(trims(reload(save(st))), [[0, 4]]);
  });
  test("a lone left half extended after the split is restored as the user left it", () => {
    let st = split(fresh(), 4.15);
    st = del(st, voClips(st)[1].id);
    st = trim(st, voClips(st)[0].id, 0, 6);
    assert.deepEqual(trims(reload(save(st))), [[0, 6]]);
  });
  test("a lone left half keeps its volume and its position", () => {
    let st = split(fresh(), 4.15);
    st = del(st, voClips(st)[1].id);
    st = timelineReducer(st, { type: "UPDATE_CLIP", clipId: voClips(st)[0].id, changes: { volume: 42 } });
    const out = reload(save(st));
    assert.equal(voClips(out)[0].volume, 42);
    assert.equal(voClips(out)[0].startTime, 0.15);
  });
});

describe("reels saved WITHOUT the marker behave as they do now", () => {
  test("a lone left half with no marker still reloads as the full file (can't be told from an untrimmed clip)", () => {
    const st = split(fresh(), 4.15);
    const saved = stripMarker(del(st, voClips(st)[1].id));
    assert.deepEqual(trims(reload(saved)), [[0, 10]]);
  });
  test("a real two-piece split with no marker is still restored (the rule from the previous fix)", () => {
    assert.deepEqual(trims(reload(stripMarker(split(fresh(), 4.15)))), [[0, 4], [4, 10]]);
  });
  test("an unsplit voiceover and old full-length duplicates behave as before", () => {
    assert.deepEqual(trims(reload(save(fresh()))), [[0, 10]]);
    const st = fresh(); const a = { ...voClips(st)[0], id: "d1" }, b = { ...voClips(st)[0], id: "d2" };
    const saved = save({ ...st, tracks: st.tracks.map((t) => (t.key === "voiceover" ? { ...t, clips: [a, b] } : t)) });
    assert.deepEqual(trims(reload(saved)), [[0, 10]]);
  });
  test("a regenerated voiceover (different file) starts fresh even if the old clip was marked", () => {
    const st = split(fresh(), 4.15);
    const saved = save(del(st, voClips(st)[1].id));
    const out = reload(saved, [scene("s1", { voiceoverUrl: "NEW.mp3", voiceoverDuration: 7 })]);
    assert.deepEqual(trims(out), [[0, 7]]);
  });
});
