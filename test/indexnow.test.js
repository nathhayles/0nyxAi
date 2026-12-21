import test from "node:test";
import assert from "node:assert/strict";
import { parseSitemap, normaliseUrls, buildPayload, KEY, KEY_LOCATION, HOST } from "../scripts/indexnow.mjs";
import { readFileSync, existsSync } from "node:fs";

test("sitemap: every <loc>, in order, no repeats, &amp; decoded", () => {
  const xml = `<urlset><url><loc>https://onyx-reelz.com/</loc></url><url><loc> https://onyx-reelz.com/a?x=1&amp;y=2 </loc></url><url><loc>https://onyx-reelz.com/</loc></url></urlset>`;
  assert.deepEqual(parseSitemap(xml), ["https://onyx-reelz.com/", "https://onyx-reelz.com/a?x=1&y=2"]);
});

test("urls: paths become full URLs; other hosts, http and junk are dropped; no repeats", () => {
  assert.deepEqual(
    normaliseUrls(["/pricing", "https://onyx-reelz.com/pricing", "https://evil.example/x", "http://onyx-reelz.com/y", "/learn#top", "  /support  "]),
    ["https://onyx-reelz.com/pricing", "https://onyx-reelz.com/learn", "https://onyx-reelz.com/support"],
  );
});

test("payload: host, key, key location and the list", () => {
  const p = buildPayload(["https://onyx-reelz.com/"]);
  assert.deepEqual(p, { host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList: ["https://onyx-reelz.com/"] });
});

test("the key file ships in public/ and holds exactly the key", () => {
  const f = new URL(`../public/${KEY}.txt`, import.meta.url);
  assert.ok(existsSync(f), "public/<key>.txt must exist, or IndexNow rejects every submission");
  assert.equal(readFileSync(f, "utf8").trim(), KEY);
});

test("indexnow is a manual script, never part of the build", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.scripts.indexnow, "node scripts/indexnow.mjs");
  assert.doesNotMatch(pkg.scripts.build + pkg.scripts.postbuild, /indexnow/);
});
