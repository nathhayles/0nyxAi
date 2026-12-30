// The recipe for a stick man scene must still be there after save and reload, a split, or a duplicate.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { sceneFields, recipeField } from "../src/utils/storyReel.js";
import { timelineReducer, importFromScenes } from "../src/reducers/timelineReducer.js";

const recipe = { v: 1, beat: { say: "Cold water.", title: "Steep" }, look: "chalkboard", voice: "en-GB-Wavenet-A", language: "en-GB", sayings: [] };
const job = (r) => ({ scenes: [{ url: "https://m.test/1.mp4", seconds: 3, title: "Steep", say: "Cold water.", voiceInVideo: true, ...(r ? { recipe: r } : {}) }] });

test("a new scene carries the recipe from the render", () => {
  assert.deepEqual(sceneFields(job(recipe))[0].storyRecipe, recipe);
  assert.equal("storyRecipe" in sceneFields(job())[0], false);
});
test("loading a saved scene keeps it, and a scene without one gains nothing", () => {
  assert.deepEqual(recipeField({ storyRecipe: recipe }), { storyRecipe: recipe });
  assert.deepEqual(recipeField({ id: 1 }), {});
  assert.deepEqual(recipeField(undefined), {});
  const editor = fs.readFileSync(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
  const normalize = editor.slice(editor.indexOf("function normalizeScene"), editor.indexOf("function makeEmptyScene"));
  assert.match(normalize, /\.\.\.recipeField\(scene\)/, "the editor's scene loader is a list of fields: the recipe has to be on it");
});
test("splitting or duplicating a clip leaves both halves pointing at the scene that holds the recipe", () => {
  const scenes = [{ id: "s1", duration: 4, url: "https://m.test/1.mp4", mediaUrl: "https://m.test/1.mp4", storyRecipe: recipe }];
  const before = JSON.stringify(scenes);
  const start = importFromScenes(scenes);
  const clipId = start.tracks.find((t) => t.key === "video").clips[0].id;
  for (const action of [{ type: "SPLIT_CLIP", clipId, atTime: 2 }, { type: "DUPLICATE_CLIP", clipId }]) {
    const clips = timelineReducer(start, action).tracks.find((t) => t.key === "video").clips;
    assert.deepEqual(clips.map((c) => c.sceneId), ["s1", "s1"], action.type);
  }
  assert.equal(JSON.stringify(scenes), before);
});
