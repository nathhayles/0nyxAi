// Run with: npm test (node --test test/)
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { estimateSceneCount, splitByMarkers, writingModeFor } from "../src/utils/sceneEstimate.js";

const filler = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");
const exact = (script) => estimateSceneCount(script, { writingMode: "verbatim" });

describe("estimateSceneCount", () => {
  test("a 2-marker script is 2 scenes, however long", () => {
    const script = `Scene 1: ${filler(70)}\n\nScene 2: ${filler(70)}`;
    assert.equal(script.split(/\s+/).length, 144);
    assert.equal(estimateSceneCount(script), 2);
  });

  test("a marker is \"Scene N:\" at the start of a line: any case, optional leading whitespace", () => {
    assert.equal(estimateSceneCount("Scene 1: Hello.\n  SCENE 2: More.\n\tscene 3 : End."), 3);
    assert.deepEqual(splitByMarkers("Scene 1: Hi there.\nScene 2: Bye."), ["Hi there.", "Bye."]);
  });

  test("\"scene 2\" mid-paragraph, no colon, or a prefix is not a marker (same as the backend)", () => {
    assert.equal(estimateSceneCount("Scene 1: We keep the scene 2 lighting, and scene 3: the reveal.\nScene 2: Night."), 2);
    assert.equal(splitByMarkers("Scene 2 lighting is softer tonight.").length, 0);
    assert.equal(splitByMarkers("## Scene 1: Open\n- Scene 2: More").length, 0);
  });

  // Same table as the backend's test/sceneCount.test.js.
  for (const [words, scenes] of [[0, 1], [12, 1], [14, 1], [15, 1], [21, 1], [22, 2], [39, 3], [65, 5], [130, 9], [1000, 50]]) {
    test(`exact words, ${words} words -> ${scenes}`, () => assert.equal(exact(filler(words)), scenes));
  }

  test("speaker labels are not narration words (same as the backend)", () => {
    assert.equal(exact(`@Opal: ${filler(21)}`), 1);
  });

  test("write it for me: the picked length, 2 by default, whatever the words", () => {
    assert.equal(estimateSceneCount(filler(200)), 2);
    assert.equal(estimateSceneCount("coffee", { writingMode: "write", sceneCount: 5 }), 5);
  });

  test("markers win over the picked length, up to the maximum", () => {
    assert.equal(estimateSceneCount("Scene 1: a.\nScene 2: b.\nScene 3: c.", { sceneCount: 1 }), 3);
    assert.equal(estimateSceneCount(Array.from({ length: 60 }, (_, i) => `Scene ${i}: x`).join("\n")), 50);
  });
});

describe("writingModeFor (which toggle Create selects)", () => {
  test("a brief selects Write it for me", () => {
    assert.equal(writingModeFor(""), "write");
    assert.equal(writingModeFor(filler(49)), "write");
  });

  test("50 words or more, or Scene markers, selects Use my exact words", () => {
    assert.equal(writingModeFor(filler(50)), "verbatim");
    assert.equal(writingModeFor("Scene 1: Hi."), "verbatim");
  });

  test("the user can switch either way", () => {
    assert.equal(writingModeFor(filler(60), { mode: "write", over: "verbatim" }), "write");
    assert.equal(writingModeFor("coffee", { mode: "verbatim", over: "write" }), "verbatim");
  });

  test("a switch made on a brief does not carry over to a pasted full script", () => {
    assert.equal(writingModeFor(filler(60), { mode: "write", over: "write" }), "verbatim");
  });
});
