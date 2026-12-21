// Run with: npm test
// A chosen voice stays chosen when the search or the language changes the list under it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveSelectedVoice, pinVoice } from "../src/utils/voiceSelection.js";

const A = { id: "a", name: "Aria" }, B = { id: "b", name: "Bruno" }, C = { id: "c", name: "Carla" };

test("a voice in the list is the selected voice, and gets pinned", () => {
  assert.equal(resolveSelectedVoice({ catalog: [A, B], selectedId: "b", pinned: null, tier: "premium" }), B);
  assert.deepEqual(pinVoice(null, B, "premium"), { voice: B, tier: "premium" });
  const p = { voice: B, tier: "premium" };
  assert.equal(pinVoice(p, B, "premium"), p, "no change when nothing changed (no needless re-render)");
});

test("the search or language changes: the chosen voice is not in the new list but stays selected", () => {
  const pinned = pinVoice(null, B, "premium");
  assert.equal(resolveSelectedVoice({ catalog: [A, C], selectedId: "b", pinned, tier: "premium" }), B);
  assert.equal(resolveSelectedVoice({ catalog: [], selectedId: "b", pinned, tier: "premium" }), B, "even while the new list is still loading");
});

test("a different tier never keeps the other tier's voice; an unknown id resolves to nothing", () => {
  const pinned = pinVoice(null, B, "premium");
  assert.equal(resolveSelectedVoice({ catalog: [A], selectedId: "b", pinned, tier: "standard" }), null);
  assert.equal(resolveSelectedVoice({ catalog: [A], selectedId: "zzz", pinned, tier: "premium" }), null);
  assert.equal(resolveSelectedVoice({ catalog: [A], selectedId: "a", pinned: null, tier: "premium" }), A);
});

test("choosing another voice replaces the pin", () => {
  let pinned = pinVoice(null, B, "premium");
  pinned = pinVoice(pinned, C, "premium");
  assert.equal(resolveSelectedVoice({ catalog: [], selectedId: "c", pinned, tier: "premium" }), C);
  assert.equal(resolveSelectedVoice({ catalog: [], selectedId: "b", pinned, tier: "premium" }), null);
});
