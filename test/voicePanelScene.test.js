// The Voice Over panel works on the scene selected in the editor, until another is picked from its own list.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { panelSceneIndex } from "../src/utils/voicePanelScene.js";

const scenes = [{ id: "a" }, { id: "b" }, { id: "c" }];

test("it starts on the scene selected in the editor, and follows it", () => {
  assert.equal(panelSceneIndex(scenes, null, "c"), 2);
  assert.equal(panelSceneIndex(scenes, null, "b"), 1);
});
test("a scene picked from the list wins", () => {
  assert.equal(panelSceneIndex(scenes, "a", "c"), 0);
});
test("the choice stays with its scene when scenes are reordered", () => {
  assert.equal(panelSceneIndex([scenes[2], scenes[0], scenes[1]], "a", "c"), 1);
});
test("a picked scene that was deleted falls back to the editor's, and then to the first", () => {
  assert.equal(panelSceneIndex(scenes, "gone", "b"), 1);
  assert.equal(panelSceneIndex(scenes, "gone", "also gone"), 0);
  assert.equal(panelSceneIndex([], null, null), 0);
});
test("number ids and string ids are the same scene", () => {
  assert.equal(panelSceneIndex([{ id: 1 }, { id: 2 }], "2", 1), 1);
  assert.equal(panelSceneIndex([{ id: 1 }, { id: 2 }], null, "2"), 1);
});
const src = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
test("the editor tells the panel which scene is selected, and a new selection drops the list pick", () => {
  assert.match(src("pages/EditorV2.jsx"), /<VoiceOverPanel\s+scenes=\{scenes\} setScenes=\{handleSetScenes\} activeScene=\{activeScene\}/);
  const panel = src("components/VoiceOverPanel.jsx");
  assert.match(panel, /panelSceneIndex\(safeScenes, pickedSceneId, activeScene\)/);
  assert.match(panel, /useEffect\(\(\) => \{ setPickedSceneId\(null\); \}, \[activeScene\]\)/);
  assert.match(panel, /onClick=\{\(\) => setPickedSceneId\(scene\?\.id \?\? null\)\}/);
  assert.doesNotMatch(panel, /setSelectedSceneIndex/);
});
