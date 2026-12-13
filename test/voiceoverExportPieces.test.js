import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { importFromScenes, timelineReducer } from "../src/reducers/timelineReducer.js";
import { voicePiecesForVideoClip, karaokeFileTime } from "../src/utils/voiceoverExport.js";

// The export builds, per video clip, the voiceover it should play. It used to take the first voiceover clip of the scene
// (.find by sceneId) and play the whole file from the clip's start, whatever the editor showed. Now it sends
// voiceoverPieces: [{ trimStart, trimEnd, offset, volumePoints? }] (seconds into the file / from the video clip's start).
const scene = (id, over = {}) => ({ id, duration: 12, mediaUrl: `m${id}.mp4`, mediaType: "video", narration: "x", voiceoverUrl: `v${id}.mp3`, voiceoverDuration: 10, ...over });
const SCENES = [scene("s1"), scene("s2")];
const track = (st, key) => st.tracks.find((t) => t.key === key);
const vids = (st) => track(st, "video").clips;
const vos = (st) => track(st, "voiceover").clips;
const fresh = () => importFromScenes(SCENES, "", "");
const piecesOf = (st, clip, sceneHasVoice = true) => voicePiecesForVideoClip({ videoClip: clip, videoClips: vids(st), voClips: vos(st), sceneHasVoice });
const OLD_FIND = (st, clip) => vos(st).find((c) => c.sceneId === clip.sceneId || Math.abs(c.startTime - clip.startTime) < 0.1);
const near = (a, b) => Math.abs(a - b) < 1e-6;

describe("an ordinary scene: the voice as the editor shows it", () => {
  test("an unmoved, untrimmed voice is sent with its default offset (always sent) and the whole file", () => {
    const st = fresh();
    const p = piecesOf(st, vids(st)[0]);
    assert.equal(p.length, 1);
    assert.ok(near(p[0].offset, 0.15)); assert.equal(p[0].trimStart, 0); assert.equal(p[0].trimEnd, 10);
  });
  test("a moved voice: the offset is its distance from the video clip's start", () => {
    let st = fresh();
    st = timelineReducer(st, { type: "MOVE_CLIP", clipId: vos(st)[0].id, startTime: 2.5 });
    assert.ok(near(piecesOf(st, vids(st)[0])[0].offset, 2.5));
  });
  test("a trimmed voice sends its trim (head and tail)", () => {
    let st = fresh();
    st = timelineReducer(st, { type: "TRIM_CLIP", clipId: vos(st)[0].id, trimStart: 1.5, trimEnd: 8 });
    const p = piecesOf(st, vids(st)[0])[0];
    assert.equal(p.trimStart, 1.5); assert.equal(p.trimEnd, 8);
  });
  test("volume points ride along on the piece", () => {
    let st = fresh();
    st = timelineReducer(st, { type: "UPDATE_CLIP", clipId: vos(st)[0].id, changes: { volumePoints: [{ t: 0, v: 100 }, { t: 4, v: 20 }] } });
    assert.deepEqual(piecesOf(st, vids(st)[0])[0].volumePoints, [{ t: 0, v: 100 }, { t: 4, v: 20 }]);
  });
  test("a lip-synced scene sends no pieces (its trim and offset are ignored); a scene with no voice sends none", () => {
    const st = fresh();
    assert.equal(voicePiecesForVideoClip({ videoClip: vids(st)[0], videoClips: vids(st), voClips: vos(st), lipSynced: true }), undefined);
    assert.equal(voicePiecesForVideoClip({ videoClip: vids(st)[0], videoClips: vids(st), voClips: [] }), undefined);
  });
  test("the voice of another scene is never picked up", () => {
    const st = fresh();
    assert.ok(piecesOf(st, vids(st)[1]).every((p) => p.offset >= 0));
    assert.equal(piecesOf(st, vids(st)[1]).length, 1);
  });
});

describe("a SPLIT VIDEO clip: each half gets only its part of the voice", () => {
  const splitVideo = (st, at) => timelineReducer(st, { type: "SPLIT_CLIP", clipId: vids(st)[0].id, atTime: at });
  test("CONFIRMED BUG (old behaviour): both halves of a split video clip find the SAME voiceover clip, played from its start", () => {
    const st = splitVideo(fresh(), 4);
    const [a, b] = vids(st).filter((c) => c.sceneId === "s1");
    assert.equal(OLD_FIND(st, a), OLD_FIND(st, b), "same clip chosen for both halves");
    assert.equal(OLD_FIND(st, b).trimStart, 0, "...and it starts from the beginning of the file for the second half too");
  });
  test("new: the first half gets the voice up to the cut, the second half gets the rest, from its own start", () => {
    const st = splitVideo(fresh(), 4);
    const [a, b] = vids(st).filter((c) => c.sceneId === "s1");
    const pa = piecesOf(st, a), pb = piecesOf(st, b);
    assert.equal(pa.length, 1); assert.equal(pb.length, 1);
    assert.ok(near(pa[0].offset, 0.15)); assert.equal(pa[0].trimStart, 0); assert.ok(near(pa[0].trimEnd, 3.85));
    assert.equal(pb[0].offset, 0); assert.ok(near(pb[0].trimStart, 3.85)); assert.equal(pb[0].trimEnd, 10);
  });
  test("together the halves play the whole voice exactly once (nothing repeated, nothing lost)", () => {
    const st = splitVideo(fresh(), 4);
    const total = vids(st).filter((c) => c.sceneId === "s1").flatMap((c) => piecesOf(st, c)).reduce((s, p) => s + (p.trimEnd - p.trimStart), 0);
    assert.ok(near(total, 10));
  });
  test("a split voice over a split video: every piece lands in the half it is in", () => {
    let st = splitVideo(fresh(), 4);
    st = timelineReducer(st, { type: "SPLIT_CLIP", clipId: vos(st)[0].id, atTime: 6 });   // voice cut at 6 s: [0,5.85] [5.85,10]
    const [a, b] = vids(st).filter((c) => c.sceneId === "s1");
    const pa = piecesOf(st, a), pb = piecesOf(st, b);
    assert.ok(pa.every((p) => p.trimEnd - p.trimStart > 0) && pb.every((p) => p.trimEnd - p.trimStart > 0));
    const sum = [...pa, ...pb].reduce((s, p) => s + (p.trimEnd - p.trimStart), 0);
    assert.ok(near(sum, 10));
  });
  test("the LAST half of a scene keeps the part of the voice that runs past its end (the export extends the scene)", () => {
    let st = fresh();
    const v = vids(st)[0]; const end = v.startTime + (v.trimEnd - v.trimStart);
    st = timelineReducer(st, { type: "MOVE_CLIP", clipId: vos(st)[0].id, startTime: end - 1 });   // voice (10 s) runs 9 s past
    const p = voicePiecesForVideoClip({ videoClip: vids(st).find((c) => c.sceneId === "s1"), videoClips: vids(st), voClips: vos(st) });
    assert.ok(near(p[0].trimEnd - p[0].trimStart, 10), "nothing is cut off at the scene end");
  });
});

describe("a half (or a scene) with NO voice sends NO voice, not 'undefined' (which makes the backend replay the whole file)", () => {
  const splitVideo = (st, at) => timelineReducer(st, { type: "SPLIT_CLIP", clipId: vids(st)[0].id, atTime: at });
  test("the voice is cut short (trimmed to 2 s), the video is split at 5 s: the second half has no voice -> [] (not undefined)", () => {
    let st = fresh();
    st = timelineReducer(st, { type: "TRIM_CLIP", clipId: vos(st)[0].id, trimStart: 0, trimEnd: 2 });   // voice now ends at 2.15 s
    st = splitVideo(st, 5);
    const [a, b] = vids(st).filter((c) => c.sceneId === "s1");
    assert.equal(piecesOf(st, a).length, 1);
    const pb = piecesOf(st, b);
    assert.ok(Array.isArray(pb) && pb.length === 0, `second half got ${JSON.stringify(pb)}`);
  });
  test("a voice moved entirely into the second half: the FIRST half has no voice -> []", () => {
    let st = splitVideo(fresh(), 5);
    const b = vids(st).filter((c) => c.sceneId === "s1")[1];
    st = timelineReducer(st, { type: "MOVE_CLIP", clipId: vos(st)[0].id, startTime: b.startTime + 0.5 });
    const a = vids(st).filter((c) => c.sceneId === "s1")[0];
    assert.deepEqual(piecesOf(st, a), []);
  });
  test("a voice that ends exactly where the half starts does not leak a sliver into it", () => {
    let st = fresh();
    st = timelineReducer(st, { type: "TRIM_CLIP", clipId: vos(st)[0].id, trimStart: 0, trimEnd: 4.85 });   // ends at 5.0
    st = splitVideo(st, 5);
    const b = vids(st).filter((c) => c.sceneId === "s1")[1];
    assert.deepEqual(piecesOf(st, b), []);
  });
  test("the user deleted the voice clip (real DELETE_CLIP) while the scene still has its voiceoverUrl -> []", () => {
    let st = fresh();
    st = timelineReducer(st, { type: "DELETE_CLIP", clipId: vos(st)[0].id });
    assert.deepEqual(piecesOf(st, vids(st)[0], true), []);
  });
  test("a scene with no voice at all (no voiceoverUrl, no voice clip) sends nothing: undefined, as before", () => {
    const st = importFromScenes([scene("s1", { voiceoverUrl: "", voiceoverDuration: 0 })], "", "");
    assert.equal(piecesOf(st, vids(st)[0], false), undefined);
  });
  test("a lip-synced scene still sends undefined, whatever its clips", () => {
    const st = fresh();
    assert.equal(voicePiecesForVideoClip({ videoClip: vids(st)[0], videoClips: vids(st), voClips: [], sceneHasVoice: true, lipSynced: true }), undefined);
  });
  test("an editor with no voice track at all (voClips not given) keeps the old behaviour: undefined", () => {
    const st = fresh();
    assert.equal(voicePiecesForVideoClip({ videoClip: vids(st)[0], videoClips: vids(st), sceneHasVoice: true }), undefined);
  });
});

describe("karaoke follows the voice in the preview", () => {
  test("file time = playhead - the voice clip's start + its trimStart (so a moved or trimmed voice keeps the highlight right)", () => {
    let st = fresh();
    st = timelineReducer(st, { type: "TRIM_CLIP", clipId: vos(st)[0].id, trimStart: 2, trimEnd: 10 });
    st = timelineReducer(st, { type: "MOVE_CLIP", clipId: vos(st)[0].id, startTime: 1 });
    const t = karaokeFileTime({ playhead: 3, activeClip: vids(st)[0], voClips: vos(st) });
    assert.ok(near(t, 3 - 1 + 2));
  });
  test("before or after the voice, nothing is highlighted (null)", () => {
    let st = fresh();
    st = timelineReducer(st, { type: "MOVE_CLIP", clipId: vos(st)[0].id, startTime: 2 });
    assert.equal(karaokeFileTime({ playhead: 0.5, activeClip: vids(st)[0], voClips: vos(st) }), null);
  });
  test("a scene with no voiceover clip keeps the old rule (time since the scene's clip started)", () => {
    const st = fresh();
    assert.ok(near(karaokeFileTime({ playhead: 7, activeClip: vids(st)[1], voClips: [] }), 7 - vids(st)[1].startTime));
  });
});

describe("wiring", () => {
  const read = (p) => readFile(new URL(p, import.meta.url), "utf8");
  test("the render request sends voiceoverPieces from the helper, and no separate single-clip trim/offset fields", async () => {
    const src = await read("../src/pages/EditorV2.jsx");
    assert.match(src, /import \{[^}]*voicePiecesForVideoClip[^}]*\} from "\.\.\/utils\/voiceoverExport\.js"/);
    assert.match(src, /voiceoverPieces:\s*voicePieces/);
    // a clip with no voice (pieces = []) also sends no voice URL, duration or points, so it is not billed or probed for one
    assert.match(src, /noVoice\s*=\s*Array\.isArray\(voicePieces\) && voicePieces\.length === 0/);
    assert.match(src, /voiceoverUrl:\s*noVoice \? null/);
    assert.doesNotMatch(src, /voiceoverTrimStart|voiceoverTrimEnd|voiceoverOffset/);
  });
  test("the preview's karaoke highlight reads the voice clip's file time", async () => {
    const src = await read("../src/pages/EditorV2.jsx");
    assert.match(src, /karaokeFileTime\(/);
  });
});
