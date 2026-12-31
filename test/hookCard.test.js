import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { timelineReducer, makeInitialState, makeClip, importFromScenes } from "../src/reducers/timelineReducer.js";
import { hookCardDeletedBy, hookCardAtStart } from "../src/utils/hookCard.js";
import { sceneAsSent } from "../src/utils/voiceByScene.js";
import { buildForm } from "../src/utils/motionTemplates.js";

const c = (trackKey, id, startTime, seconds, extra = {}) => ({ ...makeClip({ trackKey, startTime, duration: seconds, trimStart: 0, trimEnd: seconds, sourceDuration: seconds, src: `https://x/${id}`, ...extra }), id });
const reel = () => {
  const s = makeInitialState();
  const clips = {
    video: [c("video", "v1", 0, 4, { sceneId: "a" }), c("video", "v2", 4, 4, { sceneId: "b" })],
    voiceover: [c("voiceover", "vo1", 0.15, 2, { sceneId: "a" }), c("voiceover", "vo2", 4.9, 2, { sceneId: "b" })],
    avatar: [c("avatar", "av", 4, 4, { sceneId: "b" })],
    sfx: [c("sfx", "fx0", 0, 1), c("sfx", "fx1", 5.3, 1)],
    broll: [c("broll", "br", 2.5, 3)],
    fx: [c("fx", "txt", 1, 2)],
    music: [c("music", "song", 0, 8, { volumePoints: [{ t: 0, v: 100 }, { t: 3, v: 40 }], fadeOut: true })],
  };
  return { ...s, tracks: s.tracks.map((t) => ({ ...t, clips: clips[t.key] || [] })) };
};
const card = () => c("video", "hook", 0, 2.5, { sceneId: "h", hookCard: true });
const at = (state, key) => state.tracks.find((t) => t.key === key).clips.map((x) => [x.id, x.startTime, +(x.startTime + x.trimEnd - x.trimStart).toFixed(3)]);
const insert = (state) => timelineReducer(state, { type: "INSERT_HOOK_CARD", clip: card() });

test("a card on the start moves every scene, voice, presenter, effect, overlay and text by its length", () => {
  const s = insert(reel());
  assert.deepEqual(at(s, "video"), [["hook", 0, 2.5], ["v1", 2.5, 6.5], ["v2", 6.5, 10.5]]);
  assert.deepEqual(at(s, "voiceover"), [["vo1", 2.65, 4.65], ["vo2", 7.4, 9.4]]);
  assert.deepEqual(at(s, "avatar"), [["av", 6.5, 10.5]]);
  assert.deepEqual(at(s, "sfx"), [["fx0", 2.5, 3.5], ["fx1", 7.8, 8.8]]);
  assert.deepEqual(at(s, "broll"), [["br", 5, 8]]);
  assert.deepEqual(at(s, "fx"), [["txt", 3.5, 5.5]]);
});

test("music that starts with the video stays at 0, ends on the same picture, and its volume curve stays with the pictures", () => {
  const song = insert(reel()).tracks.find((t) => t.key === "music").clips[0];
  assert.deepEqual([song.startTime, song.trimEnd, song.duration, song.fadeOut], [0, 10.5, 10.5, true]);
  assert.deepEqual(song.volumePoints, [{ t: 0, v: 100 }, { t: 2.5, v: 100 }, { t: 5.5, v: 40 }]);
});

test("music placed to start later moves with the pictures instead", () => {
  const s = reel();
  s.tracks.find((t) => t.key === "music").clips = [c("music", "late", 3, 5)];
  assert.deepEqual(at(insert(s), "music"), [["late", 5.5, 10.5]]);
});

test("deleting the card puts everything back", () => {
  const before = reel(), after = timelineReducer(insert(before), { type: "DELETE_CLIP", clipId: "hook" });
  for (const key of ["video", "voiceover", "avatar", "sfx", "broll", "fx", "music"]) assert.deepEqual(at(after, key), at(before, key), key);
  const pts = after.tracks.find((t) => t.key === "music").clips[0].volumePoints;
  assert.deepEqual(pts.filter((p) => p.t > 0), [{ t: 3, v: 40 }]);
  assert.equal(pts[0].v, 100);
});

test("only deleting the card at the start moves things back", () => {
  const s = insert(reel()), tracks = s.tracks;
  assert.equal(hookCardDeletedBy({ type: "DELETE_CLIP", clipId: "hook" }, tracks), "h");
  assert.equal(hookCardDeletedBy({ type: "DELETE_CLIP", clipId: "v1" }, tracks), null);
  assert.equal(hookCardDeletedBy({ type: "TRIM_CLIP", clipId: "hook" }, tracks), null);
  assert.equal(hookCardAtStart(tracks).id, "hook");
  assert.equal(hookCardAtStart(reel().tracks), null);
  const moved = tracks.map((t) => (t.key === "video" ? { ...t, clips: t.clips.map((x) => (x.id === "hook" ? { ...x, startTime: 8 } : x)) } : t));
  assert.equal(hookCardDeletedBy({ type: "DELETE_CLIP", clipId: "hook" }, moved), null);
});

test("a timeline rebuilt from the scenes still knows which clip is the card", () => {
  const s = importFromScenes([{ id: "h", duration: 2.5, mediaUrl: "https://x/h.mp4", hookCard: true }, { id: "a", duration: 4, mediaUrl: "https://x/a.mp4" }]);
  assert.equal(hookCardAtStart(s.tracks).sceneId, "h");
});

test("a voice asked for before the card went on still lands on the scene it was asked for", () => {
  const sent = sceneAsSent([{ id: "a" }, { id: "b" }], [0, 1]);
  assert.deepEqual([sent({ id: "h" }), sent({ id: "a" }), sent({ id: "b" })], [undefined, 0, 1]);
  const engine = readFileSync(new URL("../src/hooks/useVoiceoverEngine.js", import.meta.url), "utf8");
  assert.doesNotMatch(engine, /i === idx \?/);
  assert.match(engine, /sceneAsSent\(scenes, uniqueIndexes\)/);
});

test("a hook card sends only its own fields and its one picture", () => {
  const fields = { template: "hook", headline: "Stop", label: "Tip", brandColor: "#3b6eff", images: [new Blob(["x"])], brandId: "b1" };
  const sent = [...buildForm(fields, { confirmCredits: 1 }).keys()].sort();
  assert.deepEqual(sent, ["brandColor", "brandId", "confirmCredits", "headline", "images", "label", "template"]);
});

test("the Templates box offers the hook card only when the server prices it", () => {
  const box = readFileSync(new URL("../src/components/MotionTemplatesModal.jsx", import.meta.url), "utf8");
  assert.match(box, /config\.hookCard && \["hook", "Hook card"\]/);
  assert.match(box, /<HookCardForm /);
});

test("the card's Duration box shows its real length, not the model's whole-second rounding, and cannot be typed in", () => {
  const panel = readFileSync(new URL("../src/components/StoryboardPanel.jsx", import.meta.url), "utf8");
  assert.match(panel, /sc\.hookCard \? \([\s\S]{0,400}?type="number" readOnly value=\{Number\(sc\.duration\)\}/);
});
