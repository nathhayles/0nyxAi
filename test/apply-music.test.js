import test from "node:test";
import assert from "node:assert/strict";
import { applyMusicToReel } from "../src/utils/applyMusicToReel.js";

function fake(reel, putOk = true) {
  const calls = [];
  const fn = async (url, opts) => {
    calls.push({ url, opts });
    if (opts.method === "PUT") return { ok: putOk, status: putOk ? 200 : 409, json: async () => (putOk ? {} : { error: "This reel was updated elsewhere" }) };
    return { ok: true, json: async () => reel };
  };
  return { calls, fn };
}
const track = { url: "https://example.com/a.mp3", title: "Song A" };

test("saves the track on the reel", async () => {
  const { calls, fn } = fake({ updated_at: "t1" });
  await applyMusicToReel("r1", track, {}, fn);
  assert.deepEqual(JSON.parse(calls[1].opts.body), { globalMusicUrl: track.url, globalMusicName: "Song A", expected_updated_at: "t1" });
});

test("removes the old music clip and leaves other tracks alone", async () => {
  const video = { key: "video", clips: [{ id: 1 }] };
  const { calls, fn } = fake({ updated_at: "t1", timeline: { tracks: [video, { key: "music", clips: [{ src: "old.mp3" }] }] } });
  await applyMusicToReel("r1", track, {}, fn);
  assert.deepEqual(JSON.parse(calls[1].opts.body).timeline.tracks, [video, { key: "music", clips: [] }]);
});

test("reports a failed save", async () => {
  const { fn } = fake({ updated_at: "t1" }, false);
  await assert.rejects(applyMusicToReel("r1", track, {}, fn), /updated elsewhere/);
});
