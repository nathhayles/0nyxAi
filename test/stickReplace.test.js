// Before anything replaces a stick man clip, ask. Cancel must change nothing and charge nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isStickScene, confirmStickReplace, creditLine, brandApplyQuestion } from "../src/utils/stickReplace.js";

const url = "https://cdn/motion-templates/u1/template_1798600000000_0a1b2c3d_2.mp4";
const stick = { id: 1, mediaUrl: url, voiceInVideoUrl: url, narration: "one two" };
const asked = (answer) => { const log = []; return { log, ask: (m) => { log.push(m); return answer; } }; };

test("stick man clips are recognised, including ones made before they carried a mark", () => {
  assert.equal(isStickScene(stick), true);
  assert.equal(isStickScene({ url }), true);
  assert.equal(isStickScene({ url: "https://cdn/motion-templates/u1/template_1798600000000_0a1b2c3d.mp4" }), false, "a product promo");
  assert.equal(isStickScene({ ...stick, mediaUrl: "https://cdn/other.mp4", url: "https://cdn/other.mp4" }), false, "already replaced");
  assert.equal(isStickScene(undefined), false);
});
test("an ordinary scene is never asked about", () => {
  const { log, ask } = asked(false);
  assert.equal(confirmStickReplace({ url: "https://cdn/a.mp4" }, { what: "AI video" }, ask), true);
  assert.equal(log.length, 0);
});
test("a stick man scene is asked about, with the price, and the answer is obeyed", () => {
  const no = asked(false), yes = asked(true);
  assert.equal(confirmStickReplace(stick, { what: "AI video", cost: creditLine(46) }, no.ask), false);
  assert.equal(confirmStickReplace(stick, { what: "AI video", cost: creditLine(46) }, yes.ask), true);
  assert.equal(no.log[0], "This replaces your stick man clip with AI video.\nIt will cost 46 credits.\nContinue?");
});
test("the price line says free, unknown, or nothing", () => {
  assert.equal(creditLine(0, { free: true }), "It is free for you.");
  assert.equal(creditLine(null), "Its price could not be worked out.");
  const { log, ask } = asked(true);
  confirmStickReplace(stick, { what: "a stock video" }, ask);
  assert.equal(log[0], "This replaces your stick man clip with a stock video.\nContinue?");
});
test("Apply brand says what keeps its voice and what the avatar costs", () => {
  const scenes = [stick, { ...stick, id: 2, narration: Array(160).fill("w").join(" ") }, { id: 3, url: "https://cdn/a.mp4", narration: "hi" }];
  const q = brandApplyQuestion(scenes, { default_voice_id: "v", default_avatar_id: "a" });
  assert.match(q, /including 2 stick man clips, about 800 credits/);   // 200 + 400 + 200: a minute at least each
  assert.match(q, /keep their own voice/);
  assert.doesNotMatch(q, /replaces|mutes/);
  assert.doesNotMatch(brandApplyQuestion(scenes, { default_avatar_id: "a" }), /voice/);
  assert.equal(brandApplyQuestion(scenes, { default_voice_id: "v" }), null, "a voice leaves these clips alone and costs nothing");
  assert.equal(brandApplyQuestion(scenes, { default_music_url: "m" }), null);
  assert.equal(brandApplyQuestion([scenes[2]], { default_avatar_id: "a" }), null, "no clip that speaks");
});
test("Apply brand neither prices nor promises an avatar on cartoon scenes", () => {
  const cartoon = { ...stick, id: 4, storyRecipe: { toon: {} } };
  const brand = { default_voice_id: "v", default_avatar_id: "a" };
  const q = brandApplyQuestion([cartoon, stick], brand);
  assert.match(q, /except cartoon scenes, including 1 stick man clip, about 200 credits/);
  const mixed = brandApplyQuestion([cartoon, { id: 3, url: "https://cdn/a.mp4", narration: "hi" }], brand);
  assert.doesNotMatch(mixed, /including/);
  assert.match(mixed, /about 200 credits/);
  assert.equal(brandApplyQuestion([cartoon], brand), null, "nothing changes and nothing is charged");
});
// Each way of replacing a clip must ask before it changes or sends anything.
const src = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
const askedBefore = (text, start, effect) => {
  const from = text.indexOf(start);
  assert.ok(from >= 0, `${start} exists`);
  const body = text.slice(from), gate = body.search(/confirmStickReplace|mayReplace|brandApplyQuestion/), act = body.indexOf(effect);
  assert.ok(gate >= 0 && gate < act, `${start}: asks before ${effect}`);
};
test("every way of replacing the clip asks first", () => {
  const panel = src("components/StoryboardPanel.jsx"), editor = src("pages/EditorV2.jsx");
  askedBefore(panel, "const handleSelectStock", "updateScenes(");
  askedBefore(panel, "const handleUpload = ", 'fetch("/api/media/upload"');
  askedBefore(panel, "const handleClearMedia", "updateScenes(");
  askedBefore(panel, "const changeMode", "updateField(");
  askedBefore(panel, "const applyDirectUrl", "updateScenes(");
  askedBefore(panel, "const applyLate", "onUseLateResult?.(");
  askedBefore(panel, "const generate = ", "onGenerateScene(");
  askedBefore(panel, "const lipSync = ", "onLipSyncScene(");
  askedBefore(editor, "const applyMediaToScene", "updateSceneRef.current(");
  askedBefore(editor, "onSelect={item =>", "updateScene(targetId");
  askedBefore(editor, "const applyBrandToScenes", "fetch(");
});
