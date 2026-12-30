import { test } from "node:test";
import assert from "node:assert/strict";
import { priceText, confirmText, buildForm, brollInScene, waitForRender, templatesAvailable, pickable, fileFromLibrary, reelNameFrom } from "../src/utils/motionTemplates.js";

test("the price is stated before confirming, and free accounts see what others pay", () => {
  assert.equal(priceText({ credits: 15, standardCredits: 15, free: false }), "This render costs 15 credits, taken when you confirm and refunded if it fails.");
  assert.equal(confirmText({ credits: 15, free: false }), "Render for 15 credits");
  assert.equal(priceText({ credits: 0, standardCredits: 15, free: true }), "Free for your account (others pay 15 credits).");
  assert.equal(confirmText({ credits: 0, free: true }), "Render (free)");
});
test("the form carries the confirmed price only for a render, not a preview", () => {
  const fields = { headline: "Hi", price: "", brandColor: "#3b6eff", images: [new Blob(["a"])], logo: null, audio: new Blob(["ID3"]), brandId: "b1" };
  const render = buildForm(fields, { confirmCredits: 15 });
  assert.equal(render.get("confirmCredits"), "15");
  assert.ok(render.get("audio") && render.get("brandId") === "b1" && render.getAll("images").length === 1);
  const preview = buildForm(fields);
  assert.equal(preview.get("confirmCredits"), null);
  assert.equal(preview.get("audio"), null);
});
test("the web address always goes; the video and its start time only go with a real render", () => {
  const video = new Blob(["v"]);
  const fields = { headline: "Hi", price: "", url: "onyx-reelz.com", brandColor: "#3b6eff", images: [new Blob(["a"])], logo: null, audio: null, video, videoStart: "0.4", brandId: null };
  const render = buildForm(fields, { confirmCredits: 0 });
  assert.equal(render.get("url"), "onyx-reelz.com");
  assert.equal(render.get("videoStart"), "0.4");
  assert.equal(render.get("video").size, 1);
  const preview = buildForm(fields);
  assert.equal(preview.get("url"), "onyx-reelz.com");
  assert.equal(preview.get("video"), null);
  assert.equal(buildForm({ ...fields, video: null }, { confirmCredits: 0 }).get("videoStart"), null);
});
test("B-roll that an overlay would replace is found by overlapping time", () => {
  const video = { sceneId: "s2", startTime: 5, trimStart: 0, trimEnd: 4 };
  const broll = (id, startTime, len) => ({ id, startTime, trimStart: 0, trimEnd: len });
  const tracks = [{ key: "video", clips: [video] }, { key: "broll", clips: [broll("before", 0, 5), broll("inside", 6, 1), broll("spans", 4, 3), broll("after", 9, 2)] }];
  assert.deepEqual(brollInScene(tracks, "s2").map((c) => c.id), ["inside", "spans"]);
  assert.deepEqual(brollInScene(tracks, "nope"), []);
});
test("the screen only appears when the server says so", async () => {
  const reply = (status, body) => async () => ({ ok: status < 400, status, json: async () => body });
  assert.equal(await templatesAvailable({ fetchFn: reply(404, {}), getHeaders: async () => ({}) }), null);
  assert.equal(await templatesAvailable({ fetchFn: async () => { throw new Error("x"); }, getHeaders: async () => ({}) }), null);
  assert.deepEqual(await templatesAvailable({ fetchFn: reply(200, { credits: 0 }), getHeaders: async () => ({}) }), { credits: 0 });
});
test("waiting for a render returns the clip, or the server's reason", async () => {
  const replies = [{ status: "queued" }, { status: "rendering" }, { status: "done", url: "u" }];
  const seen = [];
  const fetchFn = async () => ({ ok: true, json: async () => replies.shift() });
  const out = await waitForRender("j", { fetchFn, getHeaders: async () => ({}), wait: async () => {}, onStatus: (s) => seen.push(s) });
  assert.equal(out.url, "u");
  assert.deepEqual(seen, ["queued", "rendering"]);
  await assert.rejects(waitForRender("j", { fetchFn: async () => ({ ok: false, json: async () => ({ error: "no longer tracked" }) }), getHeaders: async () => ({}), wait: async () => {} }), /no longer tracked/);
});

test("the library only offers files the template can take", () => {
  const item = (url, type) => ({ url, type });
  assert.equal(pickable(item("https://cdn/a.PNG", "image"), "image"), true);
  assert.equal(pickable(item("https://cdn/a.heic", "image"), "image"), false);
  assert.equal(pickable(item("https://cdn/a.gif", "logo"), "logo"), false);
  assert.equal(pickable(item("https://cdn/a.mov?x=1", "video"), "video"), true);
  assert.equal(pickable(item("https://cdn/a.mkv", "video"), "video"), false);
  assert.equal(pickable(item("/api/music/file/abc", "music"), "music"), true);   // saved songs have no extension
});
test("a library file arrives as a normal file, named and typed, within the same size limits", async () => {
  const reply = (blob) => async (url, init) => { seen.push([url, init?.headers]); return { ok: true, blob: async () => blob }; };
  const seen = [];
  const file = await fileFromLibrary({ url: "https://cdn/x/abc123.jpg", name: "Front shot" }, "image", { fetchFn: reply(new Blob(["12"])), getHeaders: async () => ({ authorization: "t" }) });
  assert.deepEqual([file.name, file.type, file.size], ["Front shot.jpg", "image/jpeg", 2]);
  assert.equal(seen[0][1], undefined, "no login is sent to another site");
  await fileFromLibrary({ url: "/api/music/file/abc", name: "Song" }, "music", { fetchFn: reply(new Blob(["1"], { type: "audio/mpeg" })), getHeaders: async () => ({ authorization: "t" }) });
  assert.deepEqual(seen[1][1], { authorization: "t" });
  const big = { size: 11 * 1024 * 1024, type: "" };
  await assert.rejects(fileFromLibrary({ url: "https://cdn/a.png", name: "Huge" }, "logo", { fetchFn: async () => ({ ok: true, blob: async () => big }), getHeaders: async () => ({}) }), /Huge is over 10 MB/);
  await assert.rejects(fileFromLibrary({ url: "https://cdn/a.mp4", name: "Gone" }, "video", { fetchFn: async () => ({ ok: false }), getHeaders: async () => ({}) }), /Gone could not be loaded/);
  await assert.rejects(fileFromLibrary({ url: "https://cdn/a.mp4", name: "Blocked" }, "video", { fetchFn: async () => { throw new TypeError("Failed to fetch"); }, getHeaders: async () => ({}) }), /Blocked could not be loaded/);
});

test("an unnamed reel takes the template headline; a name already there is never replaced", () => {
  assert.equal(reelNameFrom("Untitled Reel", "  Turn a script\n into a reel "), "Turn a script into a reel");
  assert.equal(reelNameFrom("My launch", "Turn a script into a reel"), "My launch");
  assert.equal(reelNameFrom("Untitled Reel 2", "Headline"), "Untitled Reel 2");
  assert.equal(reelNameFrom("", "Headline"), "", "a name cleared by hand is left alone");
  assert.equal(reelNameFrom("Untitled Reel", "   "), "Untitled Reel");
  assert.equal(reelNameFrom("Untitled Reel", undefined), "Untitled Reel");
});
