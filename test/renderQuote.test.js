import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchRenderQuote } from "../src/utils/renderQuote.js";

const reply = (status, body) => async () => ({ ok: status < 400, json: async () => body });

test("returns the server's credits and seconds, and sends the scenes untouched", async () => {
  let sent;
  const f = async (url, init) => { sent = { url, body: JSON.parse(init.body), method: init.method }; return reply(200, { success: true, credits: 3, seconds: 150 })(); };
  const scenes = [{ url: "a.mp4", duration: 3 }];
  assert.deepEqual(await fetchRenderQuote(f, { a: 1 }, scenes), { credits: 3, seconds: 150 });
  assert.equal(sent.url, "/api/render/quote");
  assert.equal(sent.method, "POST");
  assert.deepEqual(sent.body, { scenes, renderMode: "download" });
});

test("a free export quotes 0 credits", async () => {
  assert.equal((await fetchRenderQuote(reply(200, { credits: 0, seconds: 20 }), {}, [])).credits, 0);
});

test("a refusal (over 15 minutes) shows the server's message, not a price", async () => {
  const q = await fetchRenderQuote(reply(400, { error: "This export would be 17 minutes long (max 15)." }), {}, []);
  assert.equal(q.credits, undefined);
  assert.match(q.error, /17 minutes/);
});

test("a network failure gives an error, never a made-up price", async () => {
  const q = await fetchRenderQuote(async () => { throw new Error("offline"); }, {}, []);
  assert.deepEqual(q, { error: "Could not work out the price" });
});
