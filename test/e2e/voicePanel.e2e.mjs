// Run with: node test/e2e/voicePanel.e2e.mjs
//
// Real-browser check of the Voice Over panel's Premium tab: the REAL VoiceOverPanel component on a page with a
// faked network (test/e2e/voice-harness). Checks, in Chromium:
//   - the Premium tab asks the server for the voices that speak the picked language, and says how many
//   - the chosen voice STAYS chosen when the search or the language changes the list, and Apply sends it as an
//     ElevenLabs voice (it used to go as provider "google"), even when it is not in the loaded list
//   - search matches words / word starts ("male" does not find "female") for the voices the page filters itself
//   - "Favourites only" asks for every favourite by id, wherever it is in the library, whatever language is picked
//   - a failed first index build shows its message and the standard premium voices; a build in progress says so
//   - the help text under "Use my own recording" is true
// Not part of `npm test` (needs a browser). Uses Playwright from the backend's node_modules.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
let chromium;
try { ({ chromium } = createRequire("/srv/onyx/backend/package.json")("playwright")); } catch (e) { console.error("needs Playwright (backend node_modules):", e.message); process.exit(2); }

process.env.VITE_SUPABASE_URL = "http://127.0.0.1:1"; process.env.VITE_SUPABASE_ANON_KEY = "harness";
const server = await createServer({ root: ROOT, configFile: path.join(ROOT, "test/e2e/voice-harness/vite.config.mjs"), server: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/test/e2e/voice-harness/harness.html`;
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

const failures = [];
const check = (name, ok, detail = "") => { if (!ok) failures.push(`${name}${detail ? ": " + detail : ""}`); };
const text = (page) => page.evaluate(() => document.body.innerText);
const libCalls = (page) => page.evaluate(() => window.__calls.filter((c) => c.url.includes("provider=elevenlabs")).map((c) => new URL(c.url, "http://x").searchParams).map((p) => Object.fromEntries(p)));
// the names on the voice cards only (not the "Selected:" summary or the price line, which repeat a name)
const cardNames = (page) => page.evaluate(() => [...document.querySelectorAll("div,span")].filter((e) => e.children.length === 0 && e.closest("[style*='grid']") && /^(Aria|Bruno|Carla|Dmitri|Standard) \d+$|^(Aoede|Standard C)$/.test(e.textContent.trim())).map((e) => e.textContent.trim()));
async function fresh(mock = {}) {
  const page = await browser.newPage({ viewport: { width: 420, height: 1400 } });
  await page.addInitScript((m) => { window.__initialMock = m; }, mock);
  await page.goto(base);
  await page.waitForFunction(() => window.__ready === true);
  await page.locator('button[title="Filters and volume"]').click(); // filters are closed until asked for
  await page.evaluate(() => { Object.assign(window.__mock, window.__initialMock || {}); });
  return page;
}
const premium = async (page) => { await page.getByRole("button", { name: "Premium", exact: true }).click(); await page.waitForTimeout(1500); };
const setLanguage = async (page, code) => { await page.locator("select", { has: page.locator(`option[value="${code}"]`) }).first().selectOption(code); await page.waitForTimeout(1200); };

// ── 1-2. language drives the list; chosen voice survives search and language changes; Apply sends it right ──
{
  const page = await fresh();
  await premium(page);
  let t = await text(page);
  let calls = await libCalls(page);
  check("premium asks for the picked language", calls.length > 0 && calls[0].language === "en-US", JSON.stringify(calls[0]));
  check("premium says how many voices speak it", /Premium voices that speak English \(US\): 80 found/.test(t));
  check("a Load more button for the rest", /Load more voices \(60 of 80\)/.test(t));
  await page.locator("text=Bruno 5").first().click();
  await page.locator('input[placeholder="Search voices…"]').fill("carla");
  await page.waitForTimeout(1500);
  t = await text(page);
  check("search narrows the list on the server", (await libCalls(page)).some((c) => c.q === "carla"));
  check("the chosen voice stays selected when the search hides it", /Selected: Bruno 5/.test(t) && /still selected/.test(t), t.match(/Selected:[^\n]*/)?.[0]);
  await setLanguage(page, "es-ES");
  t = await text(page);
  check("the chosen voice stays selected when the language changes", /Selected: Bruno 5/.test(t), t.match(/Selected:[^\n]*/)?.[0]);
  await page.evaluate(() => { window.__calls.length = 0; });
  await page.getByRole("button", { name: "Apply to scene" }).click();
  await page.waitForTimeout(1200);
  const batch = await page.evaluate(() => window.__calls.filter((c) => c.url.startsWith("/api/tts/generate-batch")).map((c) => JSON.parse(c.body)));
  check("Apply sends the chosen voice", batch.length === 1 && batch[0].voice === "v5", JSON.stringify(batch));
  check("Apply sends an ElevenLabs voice as ElevenLabs (it used to go as google)", batch[0]?.provider === "elevenlabs", `provider ${batch[0]?.provider}`);
  check("no errors in the page", (await page.evaluate(() => window.__errors)).length === 0, (await page.evaluate(() => window.__errors)).join(" | "));
  await page.close();
}

// ── 3. "male" does not find "female" (the voices the page filters itself: the Google ones) ──
{
  const page = await fresh();
  await premium(page);
  check("the Google premium voice is listed before searching", (await cardNames(page)).includes("Aoede"), (await cardNames(page)).join(","));
  await page.locator('input[placeholder="Search voices…"]').fill("male");
  await page.waitForTimeout(1200);
  check('"male" does not show the female Google voice', !(await cardNames(page)).includes("Aoede"), (await cardNames(page)).join(","));
  await page.locator('input[placeholder="Search voices…"]').fill("fem");
  await page.waitForTimeout(1200);
  check('"fem" (a word start) does', (await cardNames(page)).includes("Aoede"), (await cardNames(page)).join(","));
  check('the server is asked for "male" too', (await libCalls(page)).some((c) => c.q === "male"));
  await page.close();
}

// ── 4b. more than 60 (and more than 200) favourites: all of them, and Load more keeps the filter ──
{
  const favs = Array.from({ length: 230 }, (_, i) => ({ provider: "elevenlabs", voice_id: `v${i}` }));
  const page = await fresh({ favorites: favs });
  await premium(page);
  await page.getByRole("button", { name: /Favourites/ }).click();
  await page.waitForTimeout(2000);
  let calls = await libCalls(page);
  check("the favourites request asks for 200, not 60", calls.slice(-1)[0]?.limit === "200", JSON.stringify(calls.slice(-1)[0]));
  let shown = await cardNames(page);
  check("200 favourites show on the first page (not 60)", shown.length === 200, String(shown.length));
  let t = await text(page);
  check("a Load more button says 200 of 230", /Load more voices \(200 of 230\)/.test(t), t.match(/Load more[^\n]*/)?.[0]);
  await page.getByRole("button", { name: /Load more voices/ }).click();
  await page.waitForTimeout(1500);
  calls = await libCalls(page);
  const last = calls.slice(-1)[0];
  check("Load more keeps the filter: same ids, offset 200", !!last?.ids && last.ids.split(",").length === 230 && last.offset === "200" && last.language === undefined, JSON.stringify({ ...last, ids: last?.ids?.slice(0, 20) }));
  shown = await cardNames(page);
  check("all 230 favourites are listed, no repeats", shown.length === 230 && new Set(shown).size === 230, `${shown.length} / ${new Set(shown).size}`);
  t = await text(page);
  check("and no Load more is left", !/Load more voices/.test(t));
  await page.close();
}

// ── 4. Favourites only finds every favourite, wherever it is, whatever language is picked ──
{
  const favs = ["elevenlabs:v399", "elevenlabs:v3", "elevenlabs:v250", "elevenlabs:gone-voice", "google:en-US-Chirp3-HD-Aoede"];
  const page = await fresh({ favorites: favs.map((k) => ({ provider: k.split(":")[0], voice_id: k.split(":")[1] })) });
  await premium(page);
  await setLanguage(page, "ja-JP");
  await page.getByRole("button", { name: /Favourites/ }).click();
  await page.waitForTimeout(1500);
  const t = await text(page);
  const last = (await libCalls(page)).slice(-1)[0];
  check("favourites are looked up by id", last?.ids === "gone-voice,v250,v3,v399", JSON.stringify(last));
  check("without the language filter", last?.language === undefined);
  const shown = await cardNames(page);
  const want = ["Dmitri 3", "Carla 250", "Dmitri 399"]; // v3, v250, v399: other pages and other languages than the one picked
  check("all three that exist are shown (they are on other pages and in other languages)", want.every((n) => shown.includes(n)), shown.join(", "));
  check("and nothing else from the library", !shown.some((n) => /^(Aria|Bruno|Carla|Dmitri) \d+$/.test(n) && !want.includes(n)), shown.join(", "));
  check("the one that is gone is reported, not silently dropped", /1 of your favourite premium voice is no longer in the library/.test(t));
  await page.getByRole("button", { name: /Favourites/ }).click();
  await page.waitForTimeout(1500);
  check("switching favourites off returns to the language's voices", (await libCalls(page)).slice(-1)[0]?.language === "ja-JP");
  await page.close();
}

// ── 5. a failed first build is shown, with the standard voices; a build in progress says so ──
{
  const page = await fresh({ mode: "failed" });
  await premium(page);
  const t = await text(page);
  check("the failure is shown to the user", /couldn't be loaded right now/.test(t));
  check("the standard premium voices are listed", ["Standard 0", "Standard 1", "Standard 2"].every((n) => (t.match(/Standard \d/g) || []).includes(n)), (t.match(/Standard \d/g) || []).join(","));
  await page.close();
  const building = await fresh({ mode: "indexing" });
  await premium(building);
  check("a build in progress says so", /Building the premium voice index/.test(await text(building)));
  await building.close();
}

// ── 6. the help text ──
{
  const page = await fresh();
  const t = await text(page);
  check("the help text points to Earlier recordings", /kept under Earlier recordings/.test(t));
  check("and no longer says recordings are in the Library", !/drop a recording from the Library/i.test(t));
  await page.close();
}

await browser.close(); await server.close();
if (failures.length) { console.log(`FAILED (${failures.length}):`); failures.forEach((f) => console.log(" - " + f)); process.exit(1); }
console.log("PASSED: Voice Over panel, Premium tab, in a real browser");
