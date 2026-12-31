// Cartoon reel screen: what it sends, how it edits lines, and which redo a scene gets.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isToonScene, toonOptions, toonRender, toonRedo, waitForToon, voiceChoice, editLine, tooLong, SCENE_NAMES } from "../src/utils/toonReel.js";
import { canRedo } from "../src/utils/redoScene.js";

const read = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
const io = (answers) => {
  const sent = [];
  return { sent, getHeaders: async () => ({ Authorization: "Bearer t" }), fetchFn: async (url, init) => { sent.push({ url, body: init.body && JSON.parse(init.body) }); const a = answers.shift(); return { ok: a.ok !== false, json: async () => a.body }; } };
};

test("an account without cartoon reels gets no tab", async () => {
  assert.equal(await toonOptions(io([{ ok: false, body: { error: "Not found" } }])), null);
});

test("render sends the script, the voice by name only, and the price the user saw", async () => {
  const deps = io([{ body: { jobId: "j" } }]);
  await toonRender({ beats: [] }, voiceChoice({ provider: "google", id: "v", language: "en-US", label: "x", sample: "/s" }), 10, deps);
  assert.deepEqual(deps.sent[0].body, { plan: { beats: [] }, voice: { provider: "google", id: "v", language: "en-US" }, confirmCredits: 10 });
});

test("a redo asks for the price first, then sends the lines with it; a failed render is an error", async () => {
  const deps = io([{ body: {} }, { body: {} }, { body: { status: "failed", error: "Refunded." } }]);
  await toonRedo({ reelId: "r", sceneId: "s" }, deps);
  await toonRedo({ reelId: "r", sceneId: "s", lines: ["a"], confirmCredits: 0 }, deps);
  assert.deepEqual(deps.sent.map((s) => s.body), [{ reelId: "r", sceneId: "s" }, { reelId: "r", sceneId: "s", lines: ["a"], confirmCredits: 0 }]);
  await assert.rejects(waitForToon("j", { ...deps, wait: async () => {} }), /Refunded/);
});

test("editing one line leaves the rest, and a line over six words is marked", () => {
  const plan = { beats: [{ scene: "sofa", lines: [{ say: "a" }, { say: "b" }] }] };
  const next = editLine(plan, 0, 1, "c");
  assert.deepEqual(next.beats[0].lines.map((l) => l.say), ["a", "c"]);
  assert.equal(plan.beats[0].lines[1].say, "b");
  assert.equal(tooLong("one two three four five six"), false);
  assert.equal(tooLong("one two three four five six seven"), true);
  assert.equal(Object.keys(SCENE_NAMES).length, 10);
});

test("a cartoon scene gets the cartoon redo, never the stick man one", () => {
  const scene = { narration: "x", voiceInVideoUrl: "u", voiceoverStale: true, storyRecipe: { toon: {} } };
  assert.equal(canRedo(scene), false);
  assert.match(read("components/StoryboardPanel.jsx"), /onRedoToon && sc\.storyRecipe\?\.toon/);
  assert.match(read("pages/EditorV2.jsx"), /<ToonRedoModal/);
  assert.match(read("components/MotionTemplatesModal.jsx"), /<ToonReelForm/);
});

test("a cartoon scene offers no AI video, which would replace the clip and charge for it", () => {
  assert.match(read("components/StoryboardPanel.jsx"), /const card = isTemplateCard\(sc\) \|\| toon;/);
});

test("a cartoon scene offers no paid option, start or end image, or camera settings", () => {
  assert.equal(isToonScene({ storyRecipe: { toon: {} } }), true);
  assert.equal(isToonScene({ storyRecipe: { beat: {} } }), false);
  assert.equal(isToonScene(undefined), false);
  const panel = read("components/StoryboardPanel.jsx");
  for (const gate of [/!toon && onUpscaleScene && ambF\.upscale && upscaleOpen/, /\{!toon && onUpscaleScene && ambF\.upscale && \(\(\) =>/, /!toon && onLipSyncScene/,
    /!toon && index === 0/, /supports1080pUpgrade && !toon/, /resolutionOptions && !toon/, /isPresenter = regenModel === TALKING_PRESENTER && !isToonScene/]) assert.match(panel, gate);
  const hidden = panel.slice(panel.indexOf("{!toon && (<>"), panel.indexOf("</>)}", panel.indexOf("{!toon && (<>")));
  for (const part of ["Action / Background", "<PromptHelper", "Start Image", "End Frame", "startFrameModels", "continueFromPrevious"]) assert.ok(hidden.includes(part), part);
  assert.ok(!hidden.includes("Clip Audio") && !hidden.includes("Trim Clip"), "sound and trim stay");
  assert.match(read("components/AvatarPanel.jsx"), /filter\(s => !isToonScene\(s\)\)/);
  assert.match(read("components/VoiceOverPanel.jsx"), /disabled=\{paidOnToon \|\|/);
  assert.match(panel, /\{toon \? null : isPresenter \?/, "no 5s/10s buttons");
});
