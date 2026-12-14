// Run with: node test/e2e/transitionsPreview.e2e.mjs [--module=/path/to/transitionPreview.js] [--quick]
//
// Real-browser check of the in-editor transition preview. The page is built like the editor's own preview
// (EditorV2.jsx PreviewCanvas): two upload slots A and B, BOTH z-index 10 with B later in the page, each slot
// holding a hidden <img> and a <video> (the one in use is display:block), object-fit: contain, will-change on
// the slots, and the two z-index 2 Pexels buffers beneath. Every transition is played both ways, A -> B and
// B -> A (when the incoming slot is A it sits UNDER B unless the preview raises it), for every type in the
// catalog, every direction, at 0.5 s and 2 s:
//   - the outgoing clip is untouched before it starts, the incoming one is when it is done
//   - something visible happens in the middle, and the incoming clip really shows (radial, circle, wipe...)
//   - fade to black / white really go dark / bright (their sheet is above the slots)
//   - slide / wipe put the clips where the real export puts them; circle opens from the centre; radial sweeps
//     clockwise from 12 o'clock; pixelize goes blocky, from the picture the slot is showing (video or image)
//     and keeping its letterbox bars (not stretched)
//   - the slots' z-index is put back and nothing is left behind
//   - no two types look alike (dissolve and fade are the one documented exception)
// Not part of `npm test` (it needs a browser and takes a few minutes). Uses Playwright and sharp from the
// backend's node_modules; ffmpeg makes the small fixture clips.
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src/utils");
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const MODULE = arg("module") ? path.resolve(arg("module")) : path.join(SRC, "transitionPreview.js");
const QUICK = process.argv.includes("--quick");

let chromium, sharp;
try {
  const req = createRequire("/srv/onyx/backend/package.json");
  ({ chromium } = req("playwright"));
  sharp = req("sharp");
} catch (e) { console.error("needs Playwright and sharp (backend node_modules):", e.message); process.exit(2); }

const { TRANSITION_CATALOG } = await import(path.join(SRC, "transitions.js"));

// ── fixtures ───────────────────────────────────────────────────────────────
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "onyx-prev-"));
const W = 180, H = 320; // the clips are 9:16
function ff(args, name) { const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { encoding: "utf8" }); if (r.status !== 0) throw new Error(`ffmpeg ${name}: ${r.stderr}`); }
const clip = (name, source) => ff(["-f", "lavfi", "-i", source, "-t", "3", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-g", "1", path.join(dir, name)], name);
const still = (name, from) => ff(["-i", path.join(dir, from), "-frames:v", "1", path.join(dir, name)], name);
const noise = (seed) => `nullsrc=s=${W}x${H}:r=30,geq=r='random(${seed})*255':g='random(${seed + 1})*255':b='random(${seed + 2})*255'`;
clip("red.mp4", `color=c=red:s=${W}x${H}:r=30`);
clip("blue.mp4", `color=c=blue:s=${W}x${H}:r=30`);
clip("gray.mp4", `color=c=0x808080:s=${W}x${H}:r=30`);
clip("patA.mp4", `testsrc2=s=${W}x${H}:r=30`);
clip("patB.mp4", `smptebars=s=${W}x${H}:r=30`);
clip("noiseA.mp4", noise(1));
clip("noiseB.mp4", noise(7));
for (const n of ["red", "blue", "noiseA", "noiseB"]) still(`${n}.png`, `${n}.mp4`);

// ── the editor's preview layout, and a tiny static server ─────────────────────
const PAGE = (fw, fh) => `<!doctype html><body style="margin:0;background:#222">
<div id="stage" style="position:relative;width:${fw}px;height:${fh}px;overflow:hidden;background:#000">
 <video class="v2-preview-video-a" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:2;visibility:hidden" playsinline></video>
 <video class="v2-preview-video-b" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:2;visibility:hidden" playsinline></video>
 <div id="slotA" class="v2-upload-slot-a" style="position:absolute;inset:0;z-index:10;will-change:opacity,transform,clip-path,filter">
  <img id="imgA" style="position:absolute;top:0;left:0;width:100%;height:100%;object-fit:contain;display:none;background:transparent" alt="">
  <video id="vidA" style="position:absolute;top:0;left:0;width:100%;height:100%;object-fit:contain;display:none" playsinline muted></video>
 </div>
 <div id="slotB" class="v2-upload-slot-b" style="position:absolute;inset:0;z-index:10;visibility:hidden;will-change:opacity,transform,clip-path,filter">
  <img id="imgB" style="position:absolute;top:0;left:0;width:100%;height:100%;object-fit:contain;display:none;background:transparent" alt="">
  <video id="vidB" style="position:absolute;top:0;left:0;width:100%;height:100%;object-fit:contain;display:none" playsinline muted></video>
 </div>
</div>
<script type="module">
import { applyTransition } from "/m/transitionPreview.js";
const $ = (id) => document.getElementById(id);
const slot = { A: $("slotA"), B: $("slotB") };
const BASE = "position:absolute;inset:0;z-index:10;will-change:opacity,transform,clip-path,filter";
const loadVideo = (v, src) => new Promise((res) => { v.src = src; const go = () => { v.currentTime = 1; v.addEventListener("seeked", () => { v.pause(); res(); }, { once: true }); }; v.readyState >= 2 && v.currentSrc.endsWith(src) ? go() : v.addEventListener("loadeddata", go, { once: true }); });
const loadImage = (i, src) => new Promise((res) => { i.onload = res; i.src = src; });
// kind: "video" | "image"; content[s] is the file shown in slot s
window.setup = async (kind, content) => {
  for (const s of ["A", "B"]) {
    const img = $("img" + s), vid = $("vid" + s);
    if (kind === "video") { img.style.display = "none"; vid.style.display = "block"; await loadVideo(vid, "/f/" + content[s]); }
    else { vid.style.display = "none"; img.style.display = "block"; await loadImage(img, "/f/" + content[s]); }
  }
};
// outgoing slot visible, the other hidden: how the editor leaves the slots between transitions
window.reset = (from) => {
  [...$("stage").querySelectorAll("canvas")].forEach((c) => c.remove());
  [...$("stage").children].filter((c) => !c.matches(".v2-preview-video-a,.v2-preview-video-b,.v2-upload-slot-a,.v2-upload-slot-b")).forEach((c) => c.remove());
  const to = from === "A" ? "B" : "A";
  slot[from].style.cssText = BASE + ";visibility:visible;opacity:1";
  slot[to].style.cssText = BASE + ";visibility:hidden";
  window.__done = false;
};
window.only = (which, from) => { window.reset(from); const other = which === from ? (from === "A" ? "B" : "A") : from; slot[which].style.visibility = "visible"; slot[which].style.opacity = "1"; slot[other].style.visibility = "hidden"; };
window.run = (type, dir, dur, from) => { window.reset(from); const to = from === "A" ? "B" : "A"; applyTransition(type, dir, dur, slot[from], slot[to], () => { window.__done = true; }); };
window.overlays = () => [...document.querySelectorAll("canvas[data-transition-overlay]")].map((c) => c.dataset.transitionOverlay);
window.leftovers = () => ({ children: $("stage").children.length, z: [slot.A.style.zIndex, slot.B.style.zIndex], raised: [slot.A.dataset.transitionZ, slot.B.dataset.transitionZ] });
</script></body>`;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/") { res.setHeader("content-type", "text/html"); return res.end(PAGE(+url.searchParams.get("fw") || W, +url.searchParams.get("fh") || H)); }
  let file = null, type = "text/javascript";
  if (url.pathname === "/m/transitionPreview.js") file = MODULE;
  else if (url.pathname.startsWith("/m/")) file = path.join(SRC, path.basename(url.pathname));
  else if (url.pathname.startsWith("/f/")) { file = path.join(dir, path.basename(url.pathname)); type = file.endsWith(".png") ? "image/png" : "video/mp4"; }
  if (!file || !fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
  const size = fs.statSync(file).size, range = req.headers.range;
  res.setHeader("content-type", type); res.setHeader("accept-ranges", "bytes");
  if (range) {
    const [s, e] = range.replace("bytes=", "").split("-"); const start = +s, end = e ? +e : size - 1;
    res.statusCode = 206; res.setHeader("content-range", `bytes ${start}-${end}/${size}`); res.setHeader("content-length", end - start + 1);
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.setHeader("content-length", size); fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

// ── helpers ────────────────────────────────────────────────────────────────
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const pageErrors = [];
async function openPage(fw, fh) {
  const page = await browser.newPage({ viewport: { width: fw + 40, height: fh + 40 }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await page.goto(`${base}/?fw=${fw}&fh=${fh}`);
  await page.waitForFunction(() => typeof window.setup === "function", null, { timeout: 15000 }).catch(() => { console.error("the module failed to load:", pageErrors.join("; ")); process.exit(2); });
  return page;
}
const shot = async (page) => {
  const png = await page.locator("#stage").screenshot();
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, px(fx, fy) { const x = Math.min(this.w - 1, Math.floor(fx * this.w)), y = Math.min(this.h - 1, Math.floor(fy * this.h)); const i = (y * this.w + x) * 3; return [data[i], data[i + 1], data[i + 2]]; } };
};
const diff = (a, b, step = 5) => { let s = 0, n = 0; for (let i = 0; i < a.data.length; i += 3 * step) { s += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]); n += 3; } return s / n; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const luma = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
// share of horizontally neighbouring pixels that are (nearly) the same colour: ~0 for noise, ~1 for big flat blocks
const flatness = (f) => { let same = 0, n = 0; for (let y = 8; y < f.h - 8; y += 3) for (let x = 0; x < f.w - 1; x++) { const i = (y * f.w + x) * 3; n++; if (Math.abs(f.data[i] - f.data[i + 3]) + Math.abs(f.data[i + 1] - f.data[i + 4]) + Math.abs(f.data[i + 2] - f.data[i + 5]) <= 6) same++; } return same / n; };
const waitDone = async (page, dur) => { try { await page.waitForFunction(() => window.__done === true, null, { timeout: dur * 1000 + 2500 }); return true; } catch { return false; } };
async function play(page, type, dir, dur, from) {
  const eff = type === "whippan" ? Math.min(dur, 0.25) : dur; // whip pan is capped short, in the export too
  await page.evaluate(([t, d, u, f]) => window.run(t, d, u, f), [type, dir, dur, from]);
  await page.waitForTimeout(Math.max(40, eff * 500 - 60)); // the screenshot itself takes ~50 ms, so this lands near the middle
  const mid = await shot(page);
  const overlays = await page.evaluate(() => window.overlays());
  const done = await waitDone(page, dur);
  await page.waitForTimeout(80);
  const end = await shot(page);
  const left = await page.evaluate(() => window.leftovers());
  return { mid, end, done, overlays, left };
}

// ── the checks ─────────────────────────────────────────────────────────────
const failures = [], notes = [];
const fail = (label, why) => failures.push(`${label}: ${why}`);
const TYPES = Object.keys(TRANSITION_CATALOG).filter((t) => t !== "cut");
const DIRS = ["left", "right", "up", "down"];
const DURATIONS = QUICK ? [0.5] : [0.5, 2];
const FROMS = ["A", "B"]; // A -> B, then B -> A
const content = (from, outgoing, incoming) => ({ [from]: outgoing, [from === "A" ? "B" : "A"]: incoming });
const arrow = (from) => (from === "A" ? "A->B" : "B->A");

const portrait = await openPage(W, H);

for (const from of FROMS) {
  // 1. solid red -> blue video: ends, visibility, placement, z-index restored
  await portrait.evaluate(([c]) => window.setup("video", c), [content(from, "red.mp4", "blue.mp4")]);
  await portrait.evaluate((f) => window.only(f, f), from); const A = await shot(portrait);
  await portrait.evaluate((f) => window.only(f === "A" ? "B" : "A", f), from); const B = await shot(portrait);
  if (diff(A, B) < 40) throw new Error("fixture check: red and blue frames should differ");
  const RED = A.px(0.5, 0.5), BLUE = B.px(0.5, 0.5);
  const isA = (c) => dist(c, RED) < 90, isB = (c) => dist(c, BLUE) < 90;
  for (const dur of DURATIONS) for (const type of TYPES) for (const dir of TRANSITION_CATALOG[type].directional ? DIRS : [null]) {
    const label = `${arrow(from)} ${type}${dir ? " " + dir : ""} at ${dur}s`;
    await portrait.evaluate((f) => window.reset(f), from); const before = await shot(portrait);
    if (diff(before, A) > 6) fail(label, "the outgoing clip is not untouched before the transition starts");
    const { mid, end, done, left } = await play(portrait, type, dir, dur, from);
    if (!done) fail(label, "the transition never finished (onDone not called)");
    if (diff(end, B) > 8) fail(label, `after it ends it is not the incoming clip (diff ${diff(end, B).toFixed(1)})`);
    if (diff(mid, A) < 6 && diff(mid, B) < 6) fail(label, "nothing visible in the middle");
    if (left.children !== 4 || left.z.join() !== "10,10" || left.raised.some((v) => v !== undefined)) fail(label, `slots not restored or something left behind: ${JSON.stringify(left)}`);
    if (["slide", "wipe"].includes(type)) {
      const [p1, p2] = dir === "left" || dir === "right" ? [mid.px(0.1, 0.5), mid.px(0.9, 0.5)] : [mid.px(0.5, 0.1), mid.px(0.5, 0.9)];
      const firstIsA = dir === "left" || dir === "up"; // as the export: left/up -> outgoing clip first; right/down -> incoming first
      if (!(firstIsA ? isA(p1) && isB(p2) : isB(p1) && isA(p2))) fail(label, `clips are in the wrong places in the middle (${JSON.stringify([p1, p2])}; ${firstIsA ? "outgoing clip should lead" : "incoming clip should lead"})`);
    }
    if (type === "circle" && !(isB(mid.px(0.5, 0.5)) && isA(mid.px(0.03, 0.03)))) fail(label, "circle should open from the centre (incoming clip in the middle, outgoing in the corner)");
    if (type === "radial" && !(isB(mid.px(0.75, 0.5)) && isA(mid.px(0.25, 0.5)))) fail(label, "radial should sweep clockwise from 12 o'clock (right side revealed before the left)");
  }

  // 2. fade to black / white: the sheet is above both slots, so it really darkens / brightens (gray clips)
  await portrait.evaluate(([c]) => window.setup("video", c), [content(from, "gray.mp4", "gray.mp4")]);
  for (const dur of DURATIONS) {
    const dark = await play(portrait, "fadeblack", null, dur, from), bright = await play(portrait, "fadewhite", null, dur, from);
    if (!(luma(dark.mid.px(0.5, 0.5)) < 60)) fail(`${arrow(from)} fadeblack at ${dur}s`, `the black sheet is not over the picture (luma ${luma(dark.mid.px(0.5, 0.5)).toFixed(0)}, plain clip is 128)`);
    if (!(luma(bright.mid.px(0.5, 0.5)) > 190)) fail(`${arrow(from)} fadewhite at ${dur}s`, `the white sheet is not over the picture (luma ${luma(bright.mid.px(0.5, 0.5)).toFixed(0)}, plain clip is 128)`);
  }

  // 3. pixelize: blocky, from the picture the slot shows (video, or image when the video is hidden)
  for (const kind of ["video", "image"]) {
    await portrait.evaluate(([k, c]) => window.setup(k, c), [kind, content(from, kind === "video" ? "noiseA.mp4" : "noiseA.png", kind === "video" ? "noiseB.mp4" : "noiseB.png")]);
    await portrait.evaluate((f) => window.only(f, f), from); const nA = await shot(portrait);
    const baseFlat = flatness(nA);
    for (const dur of DURATIONS) {
      const { mid, overlays } = await play(portrait, "pixelize", null, dur, from);
      const f = flatness(mid);
      if (!(f > 0.7 && f > baseFlat + 0.4)) fail(`${arrow(from)} pixelize (${kind}) at ${dur}s`, `not blocky in the middle (flatness ${f.toFixed(2)} vs ${baseFlat.toFixed(2)} for the plain clip)`);
      if (!overlays.includes("pixelize")) fail(`${arrow(from)} pixelize (${kind}) at ${dur}s`, "no pixelize overlay was drawn over the slots");
    }
  }
  // images through the other transitions that hide the incoming slot's reveal
  await portrait.evaluate(([c]) => window.setup("image", c), [content(from, "red.png", "blue.png")]);
  await portrait.evaluate((f) => window.only(f, f), from); const iA = await shot(portrait);
  await portrait.evaluate((f) => window.only(f === "A" ? "B" : "A", f), from); const iB = await shot(portrait);
  for (const type of ["circle", "radial", "wipe"]) {
    const { mid, end } = await play(portrait, type, type === "wipe" ? "left" : null, 0.5, from);
    if (diff(mid, iA) < 6 && diff(mid, iB) < 6) fail(`${arrow(from)} ${type} (images)`, "nothing visible in the middle");
    if (diff(end, iB) > 8) fail(`${arrow(from)} ${type} (images)`, "after it ends it is not the incoming image");
    const c = mid.px(0.5, 0.5);
    if (type === "circle" && !(dist(c, iB.px(0.5, 0.5)) < 90)) fail(`${arrow(from)} circle (images)`, "the incoming image is not showing in the middle");
  }

  // 4. busy pictures: no two types look alike
  await portrait.evaluate(([c]) => window.setup("video", c), [content(from, "patA.mp4", "patB.mp4")]);
  const frames = {};
  for (const type of TYPES) for (const dir of TRANSITION_CATALOG[type].directional ? ["left"] : [null]) {
    frames[`${type}${dir ? " " + dir : ""}`] = (await play(portrait, type, dir, 2, from)).mid;
  }
  const names = Object.keys(frames), alike = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const d = diff(frames[names[i]], frames[names[j]]);
    if (d < 4) {
      const known = [names[i], names[j]].sort().join("|") === "dissolve|fade";
      (known ? notes : alike).push(`${names[i]} ~ ${names[j]} (${d.toFixed(1)})`);
    }
  }
  if (alike.length) fail(`${arrow(from)} distinct types`, `look the same in the middle: ${alike.join("; ")}`);
}
await portrait.close();

// 5. a 9:16 clip on a 16:9 canvas (object-fit: contain): pixelize keeps the bars instead of stretching the picture
const wide = await openPage(320, 180);
for (const from of FROMS) {
  await wide.evaluate(([c]) => window.setup("video", c), [content(from, "red.mp4", "blue.mp4")]);
  for (const type of ["pixelize", "fade"]) {
    const { mid } = await play(wide, type, null, 0.5, from);
    const bars = [mid.px(0.03, 0.5), mid.px(0.97, 0.5)], centre = mid.px(0.5, 0.5);
    if (!(bars.every((c) => luma(c) < 30) && luma(centre) > 15)) fail(`${arrow(from)} ${type} on a 16:9 canvas`, `the letterbox bars should stay black and the picture stay in the middle (bars ${JSON.stringify(bars)}, centre ${JSON.stringify(centre)}): the picture is being stretched`);
  }
}
await wide.close();

if (pageErrors.length) fail("page", `errors in the page: ${[...new Set(pageErrors)].slice(0, 3).join(" | ")}`);
await browser.close(); server.close(); fs.rmSync(dir, { recursive: true, force: true });

console.log(`module: ${MODULE}`);
console.log(`editor layout (two z-index 10 slots, img + video each), both directions, ${TYPES.length} types x directions x ${DURATIONS.join(" / ")} s checked`);
if (notes.length) console.log(`known and accepted: ${[...new Set(notes)].join("; ")} (dissolve is drawn as a fade in the preview)`);
if (failures.length) { console.log(`\nFAILED (${failures.length}):`); failures.forEach((f) => console.log(" - " + f)); process.exit(1); }
console.log("\nPASSED");
