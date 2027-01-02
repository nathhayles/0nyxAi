import { test } from "node:test";
import assert from "node:assert/strict";
import { fromDraft, toStoryboard, editLine, staleLines, withFacts, spokenSeconds, renderMinutes, loadSayings, saveSayings, draftReel, startStory, sayWord, sceneFields, listFacts } from "../src/utils/storyReel.js";

const beat = (say, facts = []) => ({ say, title: "T", layout: "one", people: [], things: [{ what: "coin", label: "" }], facts });
const lines = () => fromDraft({ beats: [beat("Cebu is an island.", ["Cebu is an island."]), beat("Hello there.")] });

test("each line keeps its own facts, and what is sent to render is only the storyboard", () => {
  const l = lines();
  assert.deepEqual(l.map((x) => x.facts), [["Cebu is an island."], []]);
  const sent = toStoryboard(l);
  assert.deepEqual(Object.keys(sent.beats[0]).sort(), ["english", "facts", "layout", "people", "say", "things", "title"]);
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
  assert.equal(spokenSeconds([{ say: "one two three four five six seven eight nine ten eleven twelve thirteen" }]), 4.8);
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

test("one scene per line, in order, with the picture, voice and length of each, and no editor captions", () => {
  const job = { scenes: [{ url: "https://cdn/1.mp4", thumbnailUrl: "https://cdn/1.jpg", seconds: 2.5, title: "Hook" }, { url: "https://cdn/2.mp4", thumbnailUrl: null, seconds: 4, title: "" }] };
  const [a, b] = sceneFields(job);
  assert.deepEqual([a.label, a.url, a.mediaUrl, a.mediaType, a.thumbnail, a.duration, a.trimStart, a.trimEnd, a.sourceDuration, a.captionsEnabled], ["Hook", "https://cdn/1.mp4", "https://cdn/1.mp4", "video", "https://cdn/1.jpg", 2.5, 0, 2.5, 2.5, false]);
  assert.deepEqual([b.label, b.thumbnail], ["Line 2", "https://cdn/2.mp4"]);
});
test("the Create page asks for a new reel; the editor does not", async () => {
  const sent = [];
  const io = { fetchFn: async (_u, init) => { sent.push(JSON.parse(init.body)); return { ok: true, json: async () => ({ jobId: "j" }) }; }, getHeaders: async () => ({}) };
  const order = { lines: lines(), look: "whiteboard", voice: "v", sayings: [] };
  await startStory({ ...order, newReel: true }, 0, io);
  await startStory(order, 0, io);
  assert.deepEqual(sent.map((s) => s.newReel), [true, false]);
});

test("length follows each language's speaking speed, with or without spaces", () => {
  assert.equal(spokenSeconds([{ say: "雨".repeat(45) }], 4.5), 10.3);
  assert.equal(spokenSeconds([{ say: "one two three four five six seven eight nine ten eleven twelve thirteen" }], 13), 4.8);
});
test("the English translation is kept with its line and refreshed with the facts", () => {
  let l = fromDraft({ beats: [{ ...beat("비가 와요."), english: "It rains." }] });
  assert.equal(l[0].english, "It rains.");
  l = withFacts(editLine(l, 0, { say: "눈이 와요." }), [["It snows."]], ["It snows."]);
  assert.deepEqual([l[0].english, staleLines(l)], ["It snows.", []]);
});
test("drafting and listing facts say which language they are in", async () => {
  const sent = [];
  const io = { fetchFn: async (_u, init) => { sent.push(JSON.parse(init.body)); return { ok: true, json: async () => ({ facts: [], english: [] }) }; }, getHeaders: async () => ({}) };
  await draftReel({ topic: "Rain", language: "ko-KR" }, io);
  await listFacts(lines(), "ko-KR", io);
  assert.deepEqual([sent[0].language, sent[1].language], ["ko-KR", "ko-KR"]);
});

test("an ElevenLabs voice costs the premium price; a free account stays free", async () => {
  const { storyConfig } = await import("../src/utils/storyReel.js");
  const config = { credits: 15, standardCredits: 15, free: false };
  assert.equal(storyConfig(config, "en-US-Wavenet-D", 20).credits, 15);
  assert.equal(storyConfig(config, "eleven:abcdefghij0123456789:en-US", 20).credits, 20);
  assert.equal(storyConfig({ ...config, free: true }, "eleven:abcdefghij0123456789:en-US", 20).credits, 0);
});
