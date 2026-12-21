// Run with: node test/e2e/largeReelQueue.e2e.mjs   (Playwright from the backend's node_modules; no network)
// The editor's export message for a reel over 40 scenes, in a real browser: waiting (others ahead), next in line, running, done, and the
// cancel path. It must never look like a failure (no red, no failure wording), and Cancel exists only while the export waits.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SHOTS = process.env.SHOTS || "/tmp/batch8-shots";
fs.mkdirSync(SHOTS, { recursive: true });
const { chromium } = createRequire("/srv/onyx/backend/package.json")("playwright");
process.env.VITE_SUPABASE_URL = "http://127.0.0.1:1"; process.env.VITE_SUPABASE_ANON_KEY = "harness";
const server = await createServer({ root: ROOT, configFile: path.join(ROOT, "test/e2e/queue-harness/vite.config.mjs"), server: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/test/e2e/queue-harness/harness.html`;
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const failures = [];
const check = (name, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${!ok && detail ? " — " + detail : ""}`); if (!ok) failures.push(name); };
const fresh = async () => { const page = await browser.newPage({ viewport: { width: 760, height: 460 } }); await page.goto(base); await page.waitForFunction(() => window.__ready === true); return page; };
const text = (page) => page.evaluate(() => document.getElementById("v2-render-indicator")?.innerText || "");
const colour = (page) => page.evaluate(() => getComputedStyle(document.getElementById("v2-render-indicator")).color);
const advance = async (page, poll) => { await page.evaluate((p) => { window.__polls.push(p); window.__advance(); }, poll); await page.waitForTimeout(250); };
const calm = async (page, label) => {
  const t = await text(page), c = await colour(page);
  check(`${label}: calm wording (no failure words)`, !/fail|error|✗|sorry|problem|wrong/i.test(t), t);
  check(`${label}: cyan, not red`, c === "rgb(77, 208, 255)", c);
};

// waiting with others ahead -> next in line -> running -> done
{
  const page = await fresh();
  await page.evaluate(() => { window.__start({ state: "waiting", ahead: 2, exclusive: true }); });
  await page.waitForTimeout(250);
  check("waiting, 2 ahead: says so", /Large reel: exports one at a time\. 2 exports are ahead of yours/.test(await text(page)), await text(page));
  await calm(page, "waiting (2 ahead)");
  check("Cancel export is offered while waiting", (await page.locator("[data-testid=queue-cancel]").count()) === 1);
  await page.screenshot({ path: path.join(SHOTS, "1-waiting-2-ahead.png") });
  await advance(page, { status: "processing", queue: { state: "waiting", ahead: 0, exclusive: true } });
  check("next in line: \"You're next\"", /You're next/.test(await text(page)), await text(page));
  await calm(page, "next in line");
  await page.screenshot({ path: path.join(SHOTS, "2-next-in-line.png") });
  await advance(page, { status: "processing", queue: { state: "running", exclusive: true } });
  check("running: exporting on its own", /exporting on its own/.test(await text(page)), await text(page));
  check("Cancel is gone once it runs", (await page.locator("[data-testid=queue-cancel]").count()) === 0);
  await calm(page, "running");
  await page.screenshot({ path: path.join(SHOTS, "3-running.png") });
  await advance(page, { status: "completed", url: "/x.mp4" });
  await page.waitForFunction(() => window.__result !== null);
  check("completes normally", /Export complete/.test(await text(page)));
  const saved = await page.evaluate(() => window.__saved);
  check("the toolbar line stays calm too", saved.length >= 3 && saved.every((s) => !/fail|error|✗/i.test(s)), JSON.stringify(saved));
  await page.close();
}

// cancel while waiting
{
  const page = await fresh();
  await page.evaluate(() => { window.__start({ state: "waiting", ahead: 1, exclusive: true }); });
  await page.waitForTimeout(250);
  await page.locator("[data-testid=queue-cancel]").click();
  await page.waitForTimeout(150);
  const calls = await page.evaluate(() => window.__calls);
  check("Cancel posts to the cancel route for the job", calls.some((c) => c.url === "/api/render/cancel/job1" && c.method === "POST"), JSON.stringify(calls));
  check("the button says it is cancelling", /Cancelling/.test(await page.locator("[data-testid=queue-cancel]").textContent()));
  await page.screenshot({ path: path.join(SHOTS, "4-cancelling.png") });
  await advance(page, { status: "failed", error: "Export cancelled. Your credits were refunded.", cancelled: true });
  await page.waitForFunction(() => window.__result !== null);
  const t = await text(page), c = await colour(page);
  check("cancelled: says cancelled and refunded", /Export cancelled\. Your credits were refunded\./.test(t), t);
  check("cancelled: not styled as a failure", c !== "rgb(248, 113, 113)" && !/✗|failed/i.test(t), c + " " + t);
  await page.screenshot({ path: path.join(SHOTS, "5-cancelled.png") });
  await page.close();
}

// the server restarted mid-export (any export, not only large ones): the boot failed and refunded it; the editor says so calmly
{
  const page = await fresh();
  await page.evaluate(() => { window.__start(undefined); });
  await page.waitForTimeout(250);
  check("an ordinary export is running (the usual indicator)", /Rendering your reel/.test(await text(page)));
  await advance(page, { status: "processing" });
  await advance(page, { status: "failed", restarted: true, error: "The server restarted while your export was running. Your credits were refunded. Please export again." });
  await page.waitForFunction(() => window.__result !== null);
  const t = await text(page), c = await colour(page);
  check("restart: says what happened", /The server restarted while your export was running\./.test(t), t);
  check("restart: says the credits are back and asks to export again", /Your credits were refunded\. Please export again\./.test(t), t);
  check("restart: calm wording (no failure words, no cross)", !/fail|error|✗|sorry|problem|wrong/i.test(t), t);
  check("restart: cyan, not red", c === "rgb(77, 208, 255)", c);
  await page.screenshot({ path: path.join(SHOTS, "6-server-restarted.png") });
  await page.close();
}

// an ordinary reel: the indicator is exactly what it always was
{
  const page = await fresh();
  await page.evaluate(() => { window.__start(undefined); });
  await page.waitForTimeout(250);
  check("a small reel: the usual text, no queue notice, no Cancel", /Rendering your reel/.test(await text(page)) && (await page.locator("[data-testid=queue-notice]").count()) === 0 && (await page.locator("[data-testid=queue-cancel]").count()) === 0, await text(page));
  await advance(page, { status: "processing" });
  await advance(page, { status: "completed", url: "/x.mp4" });
  check("and it completes", /Export complete/.test(await text(page)));
  await page.close();
}
await browser.close(); await server.close();
console.log(failures.length ? `\n${failures.length} FAILED` : "\nall passed");
process.exit(failures.length ? 1 : 0);
