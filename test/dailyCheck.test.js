import { test } from "node:test";
import assert from "node:assert/strict";
import { allowed, assertZeroBalance, safeMessage, TITLE_PREFIX, leftovers } from "../scripts/daily-check-lib.mjs";

const site = "https://onyx-reelz.com";
const ok = (method, url) => allowed({ method, url }, site);

test("reading is allowed; signing in, saving a project and price estimates are allowed", () => {
  assert.ok(ok("GET", `${site}/api/reels`));
  assert.ok(ok("POST", "https://abc.supabase.co/auth/v1/token?grant_type=password"));
  assert.ok(ok("POST", `${site}/api/reels`));
  assert.ok(ok("PUT", `${site}/api/reels/8f14e45f-ceea-467f-a0e6-1b2c3d4e5f60`));
  assert.ok(ok("DELETE", `${site}/api/reels/8f14e45f-ceea-467f-a0e6-1b2c3d4e5f60`));
  assert.ok(ok("POST", `${site}/api/kling/estimate-scenes`));
});

test("everything that could generate, charge or change anything else is blocked", () => {
  for (const path of ["/api/kling/generate", "/api/render", "/api/presenter/generate", "/api/upscale/generate", "/api/lipsync/generate",
    "/api/reels/8f14e45f/stems", "/api/reels/8f14e45f/generate-alt-text", "/api/tts/speak", "/api/music/generate", "/api/stripe/create-checkout-session"]) {
    assert.ok(!ok("POST", site + path), path);
  }
  assert.ok(!ok("DELETE", `${site}/api/account`));
  assert.ok(!ok("POST", "https://abc.supabase.co/rest/v1/profiles"));
  assert.ok(!ok("POST", "https://elsewhere.example/api/reels"));
});

test("only an exact zero balance passes", () => {
  assert.doesNotThrow(() => assertZeroBalance({ balance: 0 }));
  for (const bad of [{ balance: 50 }, { balance: "0" }, { balance: null }, {}, null]) assert.throws(() => assertZeroBalance(bad), /not zero/);
});

test("failure messages carry no secrets and no call log", () => {
  const msg = safeMessage(new Error('fill("p4ss-word") failed for me@x.com\nCall log:\n - fill("p4ss-word")'), ["p4ss-word", "me@x.com"]);
  assert.ok(!msg.includes("p4ss-word") && !msg.includes("me@x.com") && !msg.includes("Call log"), msg);
});

test("cleanup only picks up this check's own projects", () => {
  const reels = [{ id: 1, title: `${TITLE_PREFIX} 1` }, { id: 2, title: "My holiday" }, { id: 3, title: null }];
  assert.deepEqual(leftovers(reels).map((r) => r.id), [1]);
});
