import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { importFromScenes, timelineReducer } from "../src/reducers/timelineReducer.js";
import { mergeVoiceoverSettings } from "../src/utils/timelineReload.js";
import { anchorVoiceoverClips, VOICEOVER_OFFSET } from "../src/utils/sceneAutoFit.js";

// Built from the REAL reducer: importFromScenes -> SPLIT_CLIP (and TRIM_CLIP) -> JSON round trip (save) -> a fresh
// importFromScenes (load) -> mergeVoiceoverSettings -> anchorVoiceoverClips, exactly as the editor reloads a reel.
// splitClip gives the LEFT half duration = its own length, so it looks untrimmed; fixtures that give both halves the
// file's duration (3, 3) never matched what the editor really saves.
const scene = (id, over = {}) => ({ id, duration: 12, mediaUrl: `m${id}.mp4`, mediaType: "video", narration: "x", voiceoverUrl: `v${id}.mp3`, voiceoverDuration: 10, ...over });
const SCENES = [scene("s1")];
const track = (state, key) => state.tracks.find((t) => t.key === key);
const voClips = (state) => track(state, "voiceover").clips;
const split = (state, atTime) => {
  const c = voClips(state).find((x) => x.startTime < atTime && atTime < x.startTime + (x.trimEnd - x.trimStart));
  return timelineReducer(state, { type: "SPLIT_CLIP", clipId: c.id, atTime });
};
const trim = (state, id, trimStart, trimEnd) => timelineReducer(state, { type: "TRIM_CLIP", clipId: id, trimStart, trimEnd });
const save = (state) => JSON.parse(JSON.stringify(state)); // what the database round trip gives back
// what the editor does on load: rebuild from the scenes, merge the saved voiceover track, anchor to the scenes
function reload(saved, scenes = SCENES) {
  const base = importFromScenes(scenes, "", "");
  const savedVideo = track(saved, "video");
  const merged = base.tracks.map((t) => (t.key === "voiceover" ? mergeVoiceoverSettings(t, track(saved, "voiceover"), savedVideo) : t));
  const tracks = anchorVoiceoverClips(merged.map((t) => (t.key === "video" ? track(saved, "video") : t)));
  return { ...base, tracks };
}
const trims = (state) => voClips(state).map((c) => [c.trimStart, c.trimEnd]);
const fresh = () => importFromScenes(SCENES, "", "");

describe("a REAL split (SPLIT_CLIP on a 10 s voiceover) survives a reload", () => {
  test("the editor really saves the left half looking untrimmed (this is why the old check failed)", () => {
    const s = split(fresh(), 4.15);
    const [left] = voClips(s);
    assert.equal(left.duration, left.trimEnd - left.trimStart);
    assert.deepEqual(trims(s), [[0, 4], [4, 10]]);
  });
  test("split at 4 s of 10 s -> save -> reload -> both pieces, [0,4] and [4,10]", () => {
    const out = reload(save(split(fresh(), 4.15)));
    assert.deepEqual(trims(out), [[0, 4], [4, 10]]);
    assert.ok(voClips(out).every((c) => c.sceneId === "s1" && c.src === "vs1.mp3".replace("vs1", "v" + "s1")));
    assert.equal(new Set(voClips(out).map((c) => c.id)).size, 2);
  });
  test("two splits -> three pieces", () => {
    const out = reload(save(split(split(fresh(), 4.15), 7.15)));
    assert.deepEqual(trims(out), [[0, 4], [4, 7], [7, 10]]);
  });
  test("a second (and third) save and reload of the result keeps both pieces", () => {
    let st = reload(save(split(fresh(), 4.15)));
    st = reload(save(st));
    assert.deepEqual(trims(st), [[0, 4], [4, 10]]);
    st = reload(save(st));
    assert.deepEqual(trims(st), [[0, 4], [4, 10]]);
  });
  test("the second half stays where it was: at its scene's CURRENT start + its offset", () => {
    const saved = save(split(fresh(), 4.15));
    const out = reload(saved);
    assert.equal(voClips(out)[0].startTime, VOICEOVER_OFFSET);
    assert.equal(voClips(out)[1].startTime, 4.15);
    // the scene starts later now (an earlier scene got longer): both halves move with it
    const moved = JSON.parse(JSON.stringify(saved));
    track(moved, "video").clips.forEach((c) => { c.startTime += 10; });
    const out2 = reload(moved, SCENES);
    assert.ok(voClips(out2).every((c) => !("placedOffset" in c)));
  });
  test("a half extended after the split (tail dragged out, or head dragged back) is restored as the user left it", () => {
    let st = split(fresh(), 4.15);
    const [left, right] = voClips(st);
    st = trim(st, left.id, 0, 5);          // left half extended past the cut
    st = trim(st, right.id, 3.5, 10);      // right half's head dragged back too: the halves overlap
    assert.deepEqual(trims(reload(save(st))), [[0, 5], [3.5, 10]]);
  });
  test("each half keeps its own volume and volume points", () => {
    let st = fresh();
    st = timelineReducer(st, { type: "UPDATE_CLIP", clipId: voClips(st)[0].id, changes: { volumePoints: [{ t: 0, v: 100 }, { t: 8, v: 20 }] } });
    st = split(st, 4.15);
    const [l, r] = voClips(st);
    st = timelineReducer(st, { type: "UPDATE_CLIP", clipId: r.id, changes: { volume: 35 } });
    const out = voClips(reload(save(st)));
    assert.equal(out[0].volume, 100); assert.equal(out[1].volume, 35);
    assert.deepEqual(out[0].volumePoints, voClips(st)[0].volumePoints);
    assert.deepEqual(out[1].volumePoints, voClips(st)[1].volumePoints);
  });
  test("a split scene sits between its neighbours in the track", () => {
    const scenes = [scene("s0"), scene("s1"), scene("s2")];
    let st = importFromScenes(scenes, "", "");
    const s1vo = voClips(st).find((c) => c.sceneId === "s1");
    st = split(st, s1vo.startTime + 4);
    const out = reload(save(st), scenes);
    assert.deepEqual(voClips(out).map((c) => c.sceneId), ["s0", "s1", "s1", "s2"]);
  });
});

describe("what must still collapse or stay fresh", () => {
  test("old full-length duplicates (same trimStart) collapse to ONE clip, the first", () => {
    const st = fresh();
    const a = { ...voClips(st)[0], id: "d1", volume: 70 }, b = { ...voClips(st)[0], id: "d2", volume: 30 };
    const saved = save({ ...st, tracks: st.tracks.map((t) => (t.key === "voiceover" ? { ...t, clips: [a, b] } : t)) });
    const out = reload(saved);
    assert.equal(voClips(out).length, 1);
    assert.equal(voClips(out)[0].volume, 70);
    assert.deepEqual(trims(out), [[0, 10]]);
  });
  test("a duplicate of one half is dropped, the real split stays", () => {
    const st = split(fresh(), 4.15);
    const [l, r] = voClips(st);
    const saved = save({ ...st, tracks: st.tracks.map((t) => (t.key === "voiceover" ? { ...t, clips: [l, { ...l, id: "dupL" }, r] } : t)) });
    assert.deepEqual(trims(reload(saved)), [[0, 4], [4, 10]]);
  });
  test("a regenerated voiceover (different file, new length) is one fresh clip", () => {
    const saved = save(split(fresh(), 4.15));
    const regen = [scene("s1", { voiceoverUrl: "NEW.mp3", voiceoverDuration: 7 })];
    const out = reload(saved, regen);
    assert.equal(voClips(out).length, 1);
    assert.deepEqual(trims(out), [[0, 7]]);
  });
  test("an unsplit voiceover reloads exactly as before", () => {
    assert.deepEqual(trims(reload(save(fresh()))), [[0, 10]]);
  });
  test("a piece that starts past the end of a (now shorter) file is dropped, the rest stay", () => {
    const saved = save(split(split(fresh(), 4.15), 7.15));         // [0,4] [4,7] [7,10]
    const shorter = [scene("s1", { voiceoverDuration: 6 })];
    assert.deepEqual(trims(reload(saved, shorter)), [[0, 4], [4, 6]]);
  });
  test("inputs are not mutated", () => {
    const saved = save(split(fresh(), 4.15));
    const before = JSON.stringify(saved);
    reload(saved);
    assert.equal(JSON.stringify(saved), before);
  });
});
