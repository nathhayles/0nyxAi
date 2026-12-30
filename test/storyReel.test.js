import { test } from "node:test";
import assert from "node:assert/strict";
import { fromDraft, toStoryboard, editLine, staleLines, withFacts, spokenSeconds, renderMinutes, loadSayings, saveSayings, draftReel, startStory, sayWord } from "../src/utils/storyReel.js";

const beat = (say, facts = []) => ({ say, title: "T", layout: "one", people: [], things: [{ what: "coin", label: "" }], facts });
const lines = () => fromDraft({ beats: [beat("Cebu is an island.", ["Cebu is an island."]), beat("Hello there.")] });

test("each line keeps its own facts, and what is sent to render is only the storyboard", () => {
  const l = lines();
  assert.deepEqual(l.map((x) => x.facts), [["Cebu is an island."], []]);
  const sent = toStoryboard(l);
  assert.deepEqual(Object.keys(sent.beats[0]).sort(), ["facts", "layout", "people", "say", "things", "title"]);
});
test("an edited line is marked as not fact-listed until the facts are listed again", () => {
  let l = editLine(lines(), 1, { say: "Hello, the sea is warm." });
  assert.deepEqual(staleLines(l), [1]);
  l = editLine(l, 0, { title: "New title" });
  assert.deepEqual(staleLines(l), [1], "a title change needs no new facts");
  l = withFacts(l, [["Cebu is an island."], ["The sea is warm."]]);
  assert.deepEqual([staleLines(l), l[1].facts], [[], ["The sea is warm."]]);
});
test("length is estimated from the words, and the wait from the length", () => {
  assert.equal(spokenSeconds([{ say: "one two three four five six seven eight nine ten eleven twelve thirteen" }]), 5.3);
  assert.equal(renderMinutes(60), 4);
});
test("your own word readings are remembered on this browser", () => {
  const box = new Map(), store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  assert.deepEqual(loadSayings(store), []);
  saveSayings([{ word: "Cebu", saidAs: "seh boo" }, { word: "", saidAs: "x" }], store);
  assert.deepEqual(loadSayings(store), [{ word: "Cebu", saidAs: "seh boo" }]);
});
test("the requests carry the signed-in headers, and a server's reason is what you see", async () => {
  const seen = [];
  const reply = (body, ok = true) => ({ fetchFn: async (url, init) => { seen.push([url, init]); return { ok, json: async () => body, blob: async () => new Blob(["a"]) }; }, getHeaders: async () => ({ authorization: "t" }) });
  await draftReel({ topic: "Coins", instructions: "Friendly" }, reply({ storyboard: { beats: [] } }));
  assert.deepEqual(JSON.parse(seen[0][1].body), { topic: "Coins", instructions: "Friendly" });
  await startStory({ lines: lines(), look: "whiteboard", voice: "v", sayings: [{ word: "a", saidAs: "b" }] }, 0, reply({ jobId: "j" }));
  assert.equal(seen[0][0], "/api/motion-templates/story/draft");
  assert.equal(seen[0][1].headers.authorization, "t");
  const order = JSON.parse(seen[1][1].body);
  assert.deepEqual([order.look, order.voice, order.confirmCredits, order.storyboard.beats.length, order.sayings.length], ["whiteboard", "v", 0, 2, 1]);
  await assert.rejects(sayWord({ word: "a", saidAs: "", voice: "v" }, reply({ error: "Too long" }, false)), /Too long/);
});
