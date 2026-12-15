// Run with: node test/e2e/batch5.e2e.mjs   (needs Playwright from the backend's node_modules; no network, nothing paid)
// Batch 5 in a REAL browser: the real VisualsPanel (AI Studio tab, fed the 29 real row shapes), SfxPanel and StylesPanel mounted
// inside the editor's real CSS (#editor-v2 > .sidePanel) with a faked network. Screenshots go to $SHOTS (default /tmp/batch5-shots).
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SHOTS = process.env.SHOTS || "/tmp/batch5-shots";
fs.mkdirSync(SHOTS, { recursive: true });
const { chromium } = createRequire("/srv/onyx/backend/package.json")("playwright");
process.env.VITE_SUPABASE_URL = "http://127.0.0.1:1"; process.env.VITE_SUPABASE_ANON_KEY = "harness";
const server = await createServer({ root: ROOT, configFile: path.join(ROOT, "test/e2e/batch5-harness/vite.config.mjs"), server: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/test/e2e/batch5-harness/harness.html`;
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const failures = [];
const check = (name, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${!ok && detail ? " — " + detail : ""}`); if (!ok) failures.push(`${name}${detail ? ": " + detail : ""}`); };
// Synthetic media for the fake host: a short mp4, a webm and a jpg made by ffmpeg; /clips/gone.mp4 is a 404.
import { spawnSync } from "node:child_process";
import os from "node:os";
const mediaDir = fs.mkdtempSync(path.join(os.tmpdir(), "b5-media-"));
const ff = (args) => { const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...args]); if (r.status) throw new Error(String(r.stderr)); };
ff(["-f", "lavfi", "-i", "testsrc2=s=320x180:d=1:r=10", "-c:v", "libx264", "-pix_fmt", "yuv420p", path.join(mediaDir, "a.mp4")]);
ff(["-f", "lavfi", "-i", "testsrc2=s=320x180:d=1:r=10", "-c:v", "libvpx", path.join(mediaDir, "a.webm")]);
ff(["-f", "lavfi", "-i", "testsrc2=s=320x180", "-frames:v", "1", path.join(mediaDir, "a.jpg")]);
const serveMedia = async (page) => page.route("https://assets.example.test/**", (route) => {
  const u = route.request().url();
  if (u.endsWith("/gone.mp4")) return route.fulfill({ status: 404, body: "" });
  const f = u.endsWith(".mp4") ? "a.mp4" : u.endsWith(".webm") ? "a.webm" : "a.jpg";
  return route.fulfill({ status: 200, contentType: f.endsWith("mp4") ? "video/mp4" : f.endsWith("webm") ? "video/webm" : "image/jpeg", body: fs.readFileSync(path.join(mediaDir, f)), headers: { "access-control-allow-origin": "*" } });
});
async function open(panel, w, extra = "") {
  const page = await browser.newPage({ viewport: { width: w + 400, height: 900 } });
  await serveMedia(page);
  await page.goto(`${base}?panel=${panel}&w=${w}${extra}`);
  await page.waitForFunction(() => window.__ready === true);
  await page.waitForTimeout(panel === "ai" ? 3500 : 800);
  return page;
}

// ── 1. AI Studio thumbnails ──
{
  const page = await open("ai", 320);
  // the tile images are loading="lazy": one that was never scrolled to has not loaded and would read as broken, so bring every tile into view first
  const count = await page.locator(".mediaTile").count();
  for (let i = 0; i < count; i++) await page.locator(".mediaTile").nth(i).scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  const tiles = await page.evaluate(() => [...document.querySelectorAll(".mediaTile")].map((t) => {
    const img = t.querySelector(".mediaThumb img"), vid = t.querySelector(".mediaThumb video");
    return { img: img ? { ok: img.complete && img.naturalWidth > 0 } : null, vid: vid ? { w: vid.videoWidth, ready: vid.readyState } : null, placeholder: !!t.querySelector(".mediaThumbPlaceholder") };
  }));
  const broken = tiles.filter((t) => t.img && !t.img.ok);
  check("AI Studio lists all 29 saved items", tiles.length === 29, String(tiles.length));
  check("no tile shows a broken image", broken.length === 0, `${broken.length} broken of ${tiles.length}`);
  check("every tile shows something (an image or a video frame, not blank)", tiles.every((t) => (t.img && t.img.ok) || t.vid || t.placeholder));
  const blank = tiles.filter((t) => t.vid && t.vid.ready < 1).length;
  console.log(`     (${tiles.filter((t) => t.vid).length} tiles draw a frame from the video, ${blank} not loaded yet)`);
  await page.screenshot({ path: path.join(SHOTS, "ai-studio-320.png") });
  await page.close();
}

// ── 2. SFX panel: nothing outside the panel, tip, click, drag ──
for (const [w, label] of [[320, "desktop"], [240, "narrow"]]) {
  for (const tab of ["stock", "uploads"]) {
    const page = await open("sfx", w);
    if (tab === "uploads") { await page.getByRole("button", { name: "Uploads", exact: true }).click(); await page.waitForTimeout(500); }
    const m = await page.evaluate(() => {
      const panel = document.querySelector(".panelStickyContent").getBoundingClientRect();
      const cards = [...document.querySelectorAll("[data-testid=sfx-card]")];
      const out = cards.filter((c) => { const r = c.getBoundingClientRect(); return r.right > panel.right + 0.5 || r.left < panel.left - 0.5; }).length;
      const content = document.querySelector(".panelStickyContent");
      const buttons = [...document.querySelectorAll("[data-testid=sfx-card] button")].filter((b) => /Apply/.test(b.textContent));
      const cutOff = buttons.filter((b) => { const r = b.getBoundingClientRect(); return r.right > panel.right + 0.5; }).length;
      return { cards: cards.length, out, cutOff, scrollW: content.scrollWidth, clientW: content.clientWidth, applyButtons: buttons.length };
    });
    check(`SFX ${tab} @${w}px (${label}): cards found`, m.cards >= 2, JSON.stringify(m));
    check(`SFX ${tab} @${w}px (${label}): no card sticks out of the panel`, m.cards > 0 && m.out === 0, `${m.out} outside`);
    check(`SFX ${tab} @${w}px (${label}): every Apply button is fully visible`, m.applyButtons > 0 && m.cutOff === 0, `${m.cutOff} cut off`);
    check(`SFX ${tab} @${w}px (${label}): nothing scrolls sideways`, m.scrollW <= m.clientW + 1, `${m.scrollW} > ${m.clientW}`);
    await page.screenshot({ path: path.join(SHOTS, `sfx-${tab}-${w}.png`) });
    await page.close();
  }
}
{
  const page = await open("sfx", 320);
  const card = page.locator("[data-testid=sfx-card]").first();
  const tip = card.locator("[data-testid=sfx-tip]");
  check("the tip is not showing until you hover", !(await tip.isVisible().catch(() => false)));
  await card.hover();
  await page.waitForTimeout(250);
  check("hovering an effect shows 'Drag and drop or click to apply'", (await tip.isVisible().catch(() => false)) && /Drag and drop or click to apply/.test(await tip.textContent().catch(() => "")));
  const tipBox = await tip.boundingBox().catch(() => null), panelBox = await page.locator(".panelStickyContent").boundingBox();
  check("the tip stays inside the panel", !!tipBox && tipBox.x >= panelBox.x - 1 && tipBox.x + tipBox.width <= panelBox.x + panelBox.width + 1, JSON.stringify(tipBox));
  await page.screenshot({ path: path.join(SHOTS, "sfx-hover-tip-320.png") });
  // click anywhere on the card applies it
  await card.locator("[data-testid=sfx-name]").click();
  let applied = await page.evaluate(() => window.__applied.slice());
  check("clicking the card applies the effect", applied.length === 1 && applied[0].url === "/h/a.wav" && applied[0].name === "Whoosh", JSON.stringify(applied));
  // the Apply button and the player controls do not double-apply
  await card.getByRole("button", { name: "Apply", exact: true }).click();
  applied = await page.evaluate(() => window.__applied.slice());
  check("the Apply button applies once (no double apply from the card click)", applied.length === 2, String(applied.length));
  await card.locator("button:not(:has-text(\"Apply\"))").first().click(); // the play button inside the preview
  applied = await page.evaluate(() => window.__applied.slice());
  check("pressing play does not apply the effect", applied.length === 2, String(applied.length));
  // drag onto the SFX track: the payload the real drop rules accept
  await card.dragTo(page.locator("#sfx-track"));
  const drops = await page.evaluate(() => window.__drops.slice());
  check("dragging an effect onto the SFX track drops an audio clip there", drops.length === 1 && drops[0].result.action === "add" && drops[0].media.type === "audio" && drops[0].media.url === "/h/a.wav", JSON.stringify(drops));
  applied = await page.evaluate(() => window.__applied.slice());
  check("a drag does not also count as a click-apply", applied.length === 2, String(applied.length));
  await page.close();
}

// ── 3. caption background opacity slider ──
{
  const page = await open("styles", 320);
  const slider = page.locator("[data-testid=caption-bg-alpha]");
  check("a background opacity slider exists", (await slider.count()) === 1);
  if (await slider.count()) {
    check("it runs 0 to 100", (await slider.getAttribute("min")) === "0" && (await slider.getAttribute("max")) === "100");
    check("it starts at the background's current opacity (80%)", (await slider.inputValue()) === "80", await slider.inputValue());
    check("a % readout is shown", /80%/.test(await page.locator("[data-testid=caption-bg-alpha-readout]").textContent()));
    await page.screenshot({ path: path.join(SHOTS, "caption-slider-320.png") });
    const before = await page.evaluate(() => window.__scenes[0].caption_bg_alpha);
    check("nothing is stored until the user moves it (existing reels unchanged)", before === undefined, String(before));
    await page.getByRole("button", { name: "Apply to this scene" }).first().click();
    check("Apply without touching the slider still stores nothing", (await page.evaluate(() => window.__scenes[0].caption_bg_alpha)) === undefined);
    await slider.fill("35");
    check("the readout follows", /35%/.test(await page.locator("[data-testid=caption-bg-alpha-readout]").textContent()));
    await page.getByRole("button", { name: "Apply to this scene" }).first().click();
    check("Apply stores 0.35 on the scene", (await page.evaluate(() => window.__scenes[0].caption_bg_alpha)) === 0.35, String(await page.evaluate(() => window.__scenes[0].caption_bg_alpha)));
    await slider.fill("0");
    await page.getByRole("button", { name: "Apply to this scene" }).first().click();
    check("0% is storable (a fully clear box)", (await page.evaluate(() => window.__scenes[0].caption_bg_alpha)) === 0);
    await slider.fill("100");
    await page.getByRole("button", { name: "Apply to this scene" }).first().click();
    check("100% is storable", (await page.evaluate(() => window.__scenes[0].caption_bg_alpha)) === 1);
    await page.locator("#transparentBg").check();
    check("the slider is disabled when the background is transparent", await slider.isDisabled());
    await page.screenshot({ path: path.join(SHOTS, "caption-slider-transparent-320.png") });
  }
  await page.close();
}

// ── 3b. a style preset or a theme clears the chosen opacity (an earlier 0% must not leave the new style's box invisible) ──
{
  const alphaOf = (page) => page.evaluate(() => window.__scenes.map((s) => s.caption_bg_alpha ?? null));
  for (const kind of ["caption style", "theme"]) {
    const page = await open("styles", 320, "&free=1&alpha=0");
    check(`start: both scenes carry an opacity (0 and 0.3)`, JSON.stringify(await alphaOf(page)) === "[0,0.3]", JSON.stringify(await alphaOf(page)));
    await page.getByRole("button", { name: kind === "theme" ? "Themes" : "Captions", exact: true }).click();
    const pick = async () => { if (kind === "theme") await page.locator("div[style*='cursor: pointer']").filter({ hasText: /\w/ }).first().click(); else await page.getByText("Bold", { exact: true }).first().click(); };
    await pick();
    await page.getByRole("button", { name: "This scene" }).click();
    check(`${kind} applied to THIS scene clears that scene's opacity only`, JSON.stringify(await alphaOf(page)) === "[null,0.3]", JSON.stringify(await alphaOf(page)));
    await pick();
    await page.getByRole("button", { name: "All scenes" }).click();
    check(`${kind} applied to ALL scenes clears every scene's opacity`, JSON.stringify(await alphaOf(page)) === "[null,null]", JSON.stringify(await alphaOf(page)));
    await page.getByRole("button", { name: "Custom", exact: true }).click();
    const sl = page.locator("[data-testid=caption-bg-alpha]");
    // the colour's own opacity: the style keeps the scene's rgba(0,0,0,0.8); a theme brings its own background colour
    const own = await page.evaluate(() => { const m = String(window.__scenes[0].caption_bg_color).match(/rgba?\([^)]*?,\s*([\d.]+)\)$/); return m ? Math.round(parseFloat(m[1]) * 100) : 100; });
    check(`the Custom slider is back to the colour's own opacity (${own}%) after a ${kind}`, Number(await sl.inputValue()) === own, `${await sl.inputValue()} vs ${own}`);
    await page.close();
  }
}

// ── 3c. Themes: what a theme did is said out loud; the Custom tab has no palette section ──
{
  const page = await open("styles", 320, "&free=1");
  await page.getByRole("button", { name: "Themes", exact: true }).click();
  await page.locator("div[style*='cursor: pointer']").filter({ hasText: /Cinematic/ }).first().click();
  await page.getByRole("button", { name: "This scene" }).click();
  const note = page.locator("[data-testid=theme-applied-note]");
  check("after applying a theme a note says what changed", (await note.count()) === 1);
  const nt = (await note.textContent().catch(() => "")) || "";
  check("it names the theme and the scene", /Cinematic/.test(nt) && /this scene/i.test(nt), nt);
  check("it says the caption colours changed", /caption colou?rs/i.test(nt), nt);
  check("it says the style prompt is used when a scene is generated or regenerated (existing video is not redrawn)", /regenerat/i.test(nt) && /not redrawn|existing/i.test(nt), nt);
  // the Custom Palette and Preset Palettes were removed (they only saved custom_palette on the scene; nothing read it)
  await page.getByRole("button", { name: "Custom", exact: true }).click();
  const tabText = await page.evaluate(() => document.body.innerText);
  check("the Custom tab no longer shows a Custom Palette or Preset Palettes", !/Custom Palette|Preset Palettes/i.test(tabText) && (await page.locator("[data-testid=custom-palette-note]").count()) === 0);
  check("the caption colour controls are all still there (text, background, opacity, highlight, position, font, size)", ["Text colour", "Background colour", "Background opacity", "Karaoke Highlight", "Position", "Font size"].every((t) => tabText.toLowerCase().includes(t.toLowerCase())), tabText.slice(0, 200));
  check("there is exactly one pair of Apply buttons (the caption's)", (await page.getByRole("button", { name: "Apply to this scene" }).count()) === 1 && (await page.getByRole("button", { name: "Apply to all" }).count()) === 1);
  await page.getByRole("button", { name: "Apply to this scene" }).click();
  check("applying writes no custom_palette", (await page.evaluate(() => window.__scenes.every((s) => !("custom_palette" in s)))) === true);
  await page.close();
}

// ── 4. hex backgrounds: preview and slider show 82%, what the export has always drawn for a hex colour ──
{
  const page = await open("styles", 320, "&bg=%23000000");
  const sl = page.locator("[data-testid=caption-bg-alpha]");
  check("a hex background reads 82% on the slider", (await sl.inputValue()) === "82", await sl.inputValue());
  const bgOf = () => page.evaluate(() => getComputedStyle([...document.querySelectorAll("div")].filter((d) => d.textContent === "Preview caption text").pop()).backgroundColor);
  check("and the preview strip paints it at 82%", /rgba\(0, 0, 0, 0\.82\)/.test(await bgOf()), await bgOf());
  await page.close();
  const p2 = await open("styles", 320, "&bg=rgb(0,0,0)");
  check("rgb() with no alpha still reads 100% (the export draws it opaque)", (await p2.locator("[data-testid=caption-bg-alpha]").inputValue()) === "100");
  await p2.close();
}

// ── 5. preview vs export: the editor preview paints the caption box with withAlpha(bg, alpha); the export (backend test
//       caption-bg-alpha.test.js) measures a black box of opacity a over mid-grey at 128 x (1 - a). Chromium must agree. ──
{
  const { withAlpha } = await import(path.join(ROOT, "src/utils/captionBg.js"));
  const page = await browser.newPage({ viewport: { width: 200, height: 100 } });
  for (const a of [0, 0.25, 0.35, 0.5, 0.8, 1]) {
    await page.setContent(`<body style="margin:0;background:#808080"><div style="width:200px;height:100px;background:${withAlpha("rgba(0,0,0,0.8)", a)}"></div></body>`);
    const buf = await page.screenshot({ clip: { x: 50, y: 40, width: 1, height: 1 } });
    // decode the 1x1 png via a canvas in the page
    const lum = await page.evaluate(async (b64) => { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); const c = document.createElement("canvas"); c.width = c.height = 1; const x = c.getContext("2d"); x.drawImage(img, 0, 0); return x.getImageData(0, 0, 1, 1).data[0]; }, buf.toString("base64"));
    check(`preview @${Math.round(a * 100)}% paints luma ${lum}, export measures ${(128 * (1 - a)).toFixed(0)}`, Math.abs(lum - 128 * (1 - a)) <= 2, `${lum}`);
  }
  await page.close();
}
await browser.close(); await server.close();
console.log(failures.length ? `\n${failures.length} FAILED` : "\nall passed");
process.exit(failures.length ? 1 : 0);
