import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { toonRender, toonOptions, voiceChoice } from "../src/utils/toonReel.js";
import { canRedo } from "../src/utils/redoScene.js";

const deps = (status, body, seen = []) => ({ getHeaders: async () => ({ authorization: "x" }), fetchFn: async (url, init) => { seen.push({ url, init }); return { ok: status < 400, status, json: async () => body }; } });

test("a render sends the script, the voice and the price the user agreed to", async () => {
  const seen = [];
  await toonRender({ lines: [] }, { provider: "google", id: "en-US-Wavenet-F", language: "en-US" }, 22, false, deps(202, { jobId: "j" }, seen));
  assert.equal(seen[0].url, "/api/motion-templates/toon/render");
  assert.deepEqual(JSON.parse(seen[0].init.body), { plan: { lines: [] }, voice: { provider: "google", id: "en-US-Wavenet-F", language: "en-US" }, confirmCredits: 22, newReel: false });
});

test("an account without cartoon reels gets no tab, and only the voice's name is sent", async () => {
  assert.equal(await toonOptions(deps(404, { error: "Not found" })), null);
  assert.deepEqual(voiceChoice({ provider: "elevenlabs", id: "abc", language: "en-US", label: "Sarah", sample: "https://x" }), { provider: "elevenlabs", id: "abc", language: "en-US" });
});

test("the stick man redo button is not offered on a cartoon line", () => {
  assert.equal(canRedo({ narration: "new words", voiceoverStale: true, storyRecipe: { toon: { line: { say: "old" } } } }), false);
});

test("the Templates box offers cartoon reels only when the server has them", () => {
  const box = readFileSync(new URL("../src/components/MotionTemplatesModal.jsx", import.meta.url), "utf8");
  assert.match(box, /toon && \["toon", "Cartoon reel"\]/);
  assert.match(box, /<ToonReelForm /);
});
