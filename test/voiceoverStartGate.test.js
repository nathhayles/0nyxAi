// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldHoldForVoiceover, READY_TO_PLAY, MAX_HOLD_SECONDS } from "../src/utils/voiceoverStartGate.js";

const vo1 = { id: "vo1", src: "a.mp3", startTime: 0.15, trimStart: 0, trimEnd: 3 };
const vo2 = { id: "vo2", src: "b.mp3", startTime: 5.15, trimStart: 0, trimEnd: 3 };
const els = (m) => (clip) => m[clip.id];

test("scene 1 at playback start, voiceover still loading: hold", () => {
  assert.equal(shouldHoldForVoiceover({ clips: [vo1, vo2], playhead: 0.12, heldSeconds: 0, elementFor: els({ vo1: { readyState: 1 }, vo2: { readyState: 4 } }) }), true);
});

test("playback starting at 0 waits for scene 1's voiceover that starts at 0.15 s", () => {
  assert.equal(shouldHoldForVoiceover({ clips: [vo1], playhead: 0, heldSeconds: 0, elementFor: els({ vo1: { readyState: 2 } }) }), true);
});

test("can start but may stall (HAVE_FUTURE_DATA): still hold", () => {
  assert.equal(shouldHoldForVoiceover({ clips: [vo1], playhead: 0, heldSeconds: 0, elementFor: els({ vo1: { readyState: 3 } }) }), true);
});

test("ready to play: go", () => {
  assert.equal(shouldHoldForVoiceover({ clips: [vo1], playhead: 0.12, heldSeconds: 0, elementFor: els({ vo1: { readyState: READY_TO_PLAY } }) }), false);
});

test("seek into scene 2 while its file isn't loaded: hold; not-in-range clips don't matter", () => {
  const elementFor = els({ vo1: { readyState: 0 }, vo2: { readyState: 2 } });
  assert.equal(shouldHoldForVoiceover({ clips: [vo1, vo2], playhead: 6, heldSeconds: 0, elementFor }), true);
  assert.equal(shouldHoldForVoiceover({ clips: [vo2], playhead: 3.5, heldSeconds: 0, elementFor }), false);
  assert.equal(shouldHoldForVoiceover({ clips: [vo2], playhead: 4.7, heldSeconds: 0, elementFor }), true); // starts in 0.45 s
});

test("never waits forever, or on a file that failed to load", () => {
  const elementFor = els({ vo1: { readyState: 0 } });
  assert.equal(shouldHoldForVoiceover({ clips: [vo1], playhead: 0.15, heldSeconds: MAX_HOLD_SECONDS, elementFor }), false);
  assert.equal(shouldHoldForVoiceover({ clips: [vo1], playhead: 0.15, heldSeconds: 0, elementFor: els({ vo1: { readyState: 0, failed: true } }) }), false);
});

test("no voiceover in range: go", () => {
  assert.equal(shouldHoldForVoiceover({ clips: [], playhead: 0, heldSeconds: 0, elementFor: () => undefined }), false);
});
