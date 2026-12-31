// A cartoon or stick man reel that finishes after its box was closed: it goes into the reel as it is by then, Undo still
// works, and it never goes into a different reel. Uses the editor's own timeline reducer and undo history.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { claimReel, registerEditor, ELSEWHERE } from "../src/utils/reelDelivery.js";
import { placeReelScenes } from "../src/utils/storyReel.js";
import { timelineReducer, makeInitialState, makeClip } from "../src/reducers/timelineReducer.js";
import { createHistory } from "../src/utils/historyStack.js";

const job = { scenes: [{ url: "a.mp4", seconds: 4, title: "One", say: "a", voiceInVideo: true }, { url: "b.mp4", seconds: 6, title: "Two", say: "b", voiceInVideo: true }] };

// A stand-in editor holding what the real one holds, changed the way it changes it.
const editor = (reelId) => {
  let state = makeInitialState(), scenes = [], n = 0;
  const history = createHistory();
  const snapshot = () => structuredClone({ state, scenes });
  const dispatch = (action) => { state = timelineReducer(state, action); };
  const self = {
    id: reelId, loaded: true, calls: [],
    reelId: () => self.id, ready: () => self.loaded,
    addOwn(sceneId, seconds) {   // the user's own edit
      history.record(snapshot);
      scenes = [...scenes, { id: sceneId }];
      const start = self.video().reduce((max, c) => Math.max(max, c.startTime + c.trimEnd - c.trimStart), 0);
      dispatch({ type: "ADD_CLIP", clip: makeClip({ sceneId, startTime: start, duration: seconds, trimEnd: seconds }) });
    },
    add(finished, how) {
      self.calls.push(how);
      const { added, clips } = placeReelScenes(finished, state.tracks, (fields) => ({ id: `r${++n}`, ...fields }));
      history.record(snapshot);
      scenes = [...scenes, ...added];
      for (const clip of clips) dispatch({ type: "ADD_CLIP", clip: makeClip(clip) });
    },
    undo() { const prev = history.undo(snapshot()); state = prev.state; scenes = prev.scenes; },
    video: () => state.tracks.find((t) => t.key === "video").clips,
    ids: () => scenes.map((s) => s.id),
  };
  return self;
};
const spans = (ed) => ed.video().map((c) => [c.sceneId, c.startTime, c.startTime + c.trimEnd - c.trimStart]);

test("box closed, more edits made: the clips follow the newer ones, and one Undo takes back only the reel", () => {
  const ed = editor("reel-1"), said = [];
  const close = registerEditor(ed);
  ed.addOwn("s1", 5);
  const deliver = claimReel((m) => said.push(m));   // Render is pressed
  ed.addOwn("s2", 8);                               // the box is closed and the user carries on
  assert.equal(deliver(job, { boxClosed: true }), true);
  assert.deepEqual(spans(ed), [["s1", 0, 5], ["s2", 5, 13], ["r1", 13, 17], ["r2", 17, 23]]);
  assert.deepEqual([ed.calls, said], [[{ boxClosed: true }], []]);
  ed.undo();
  assert.deepEqual([ed.ids(), spans(ed)], [["s1", "s2"], [["s1", 0, 5], ["s2", 5, 13]]]);
  ed.undo();
  assert.deepEqual(ed.ids(), ["s1"]);
  close();
});

test("a different reel is open: nothing is added to it, and the user is told the clips are in the Library", () => {
  const first = editor("reel-1"), other = editor("reel-2"), said = [];
  const close = registerEditor(first);
  const deliver = claimReel((m) => said.push(m));
  close();
  const closeOther = registerEditor(other);
  other.addOwn("x", 3);
  assert.equal(deliver(job, { boxClosed: true }), false);
  assert.deepEqual([other.ids(), first.ids(), said], [["x"], [], [ELSEWHERE]]);
  assert.match(ELSEWHERE, /in your Library/);
  closeOther();
});

test("no editor open, or the reel still loading, is the same; the same reel opened again gets the clips", () => {
  const first = editor(null), said = [];
  const close = registerEditor(first);
  const deliver = claimReel((m) => said.push(m));
  first.id = "reel-9";   // a new reel is given its id while the render runs
  close();
  assert.equal(deliver(job), false);
  const again = editor("reel-9");
  again.loaded = false;
  const closeAgain = registerEditor(again);
  assert.equal(deliver(job), false);
  again.loaded = true;
  assert.equal(deliver(job), true);
  assert.deepEqual([said.length, again.ids().length, first.ids().length], [2, 2, 0]);
  closeAgain();
  const unsaved = editor(null), another = editor(null);
  registerEditor(unsaved)();
  const closeUnsaved = registerEditor(unsaved), lost = claimReel((m) => said.push(m));
  closeUnsaved();
  const closeAnother = registerEditor(another);
  assert.equal(lost(job), false, "two unsaved reels are not the same reel");
  closeAnother();
});

test("the editor and both reel forms are wired to it", () => {
  const read = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  const page = read("pages/EditorV2.jsx");
  assert.match(page, /addTemplateClipRef\.current = addTemplateClip;/);
  assert.match(page, /add: \(job, how\) => addTemplateClipRef\.current\(job, how\)/);
  assert.match(page, /claim=\{claimReel\}/);
  for (const form of ["components/ToonReelForm.jsx", "components/StoryReelForm.jsx"]) {
    assert.match(read(form), /const deliver = claim\?\.\(\);/);
    assert.match(read(form), /deliver\(job, \{ boxClosed: !open\.current \}\)/);
  }
});
