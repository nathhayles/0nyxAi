import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { TIPS, tipText } from "../src/data/tooltips.js";
import * as creditPrices from "../src/data/creditPrices.js";
import { computeTipPosition, tipTarget, TIP_GAP, TIP_MARGIN } from "../src/utils/tipLogic.js";

const SRC = path.resolve("src");
function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p, out); else if (/\.jsx$/.test(f.name)) out.push(p);
  }
  return out;
}
const files = walk(SRC).filter((f) => !f.endsWith("TipLayer.jsx"));
const text = files.map((f) => fs.readFileSync(f, "utf8")).join("\n");

// Ids used by the pages: literal data-tip="x" and TlBtn tip="x", plus the two dynamic families.
function usedIds() {
  const ids = new Set();
  for (const m of text.matchAll(/(?:data-tip|\btip)="([a-zA-Z0-9.]+)"/g)) ids.add(m[1]);
  const editor = fs.readFileSync(path.join(SRC, "pages/EditorV2.jsx"), "utf8");
  const block = editor.slice(editor.indexOf("const SIDEBAR_TABS"), editor.indexOf("];", editor.indexOf("const SIDEBAR_TABS")));
  for (const m of block.matchAll(/key:\s*"(\w+)"/g)) ids.add(`editor.tab.${m[1]}`);
  assert.match(text, /data-tip=\{`editor\.tab\.\$\{t\.key\}`\}/, "the editor tab family is wired");
  assert.match(text, /data-tip=\{`create\.writing\.\$\{id\}`\}/, "the create writing family is wired");
  ids.add("create.writing.write"); ids.add("create.writing.verbatim");
  return ids;
}

test("every control that opts in has copy", () => {
  const missing = [...usedIds()].filter((id) => !(id in TIPS));
  assert.deepEqual(missing, []);
});

test("no copy sits unused", () => {
  const used = usedIds();
  assert.deepEqual(Object.keys(TIPS).filter((id) => !used.has(id)), []);
});

test("at least 40 controls have a tooltip", () => {
  assert.ok(usedIds().size >= 40, `only ${usedIds().size}`);
});

test("no price is typed into the copy: plain strings have no digits or $, and function tips only get numbers from creditPrices", () => {
  const src = fs.readFileSync(path.join(SRC, "data/tooltips.js"), "utf8");
  const code = src.slice(src.indexOf("export const TIPS"), src.indexOf("export function tipText"));
  assert.ok(!/\d+(\.\d+)?\s*(credits?|cr\b)/i.test(code), "a literal '<number> credits' is typed in tooltips.js");
  assert.ok(!/\$\s?\d|£|€/.test(code), "a money amount is typed in tooltips.js");
  for (const [id, t] of Object.entries(TIPS)) {
    if (typeof t === "string") assert.ok(!/\d/.test(t), `digit in plain copy for ${id}: ${t}`);
  }
  // Every function tip draws its numbers from the prices object it is handed.
  const tokens = new Proxy({}, { get: (_, k) => `<<${String(k)}>>` });
  let functionTips = 0;
  for (const [id, t] of Object.entries(TIPS)) {
    if (typeof t !== "function") continue;
    functionTips += 1;
    const out = t(tokens);
    assert.match(out, /<<[A-Z_0-9]+>>/, `${id} should read a price constant`);
    // "per 100 characters" is a unit, not a price; nothing else numeric may be typed.
    assert.ok(!/\d/.test(out.replace(/<<[A-Z_0-9]+>>/g, "").replace("per 100 characters", "")), `${id} has a typed number`);
    for (const k of out.match(/<<([A-Z_0-9]+)>>/g).map((x) => x.slice(2, -2))) assert.ok(k in creditPrices, `${id} reads ${k}, which is not in creditPrices.js`);
  }
  assert.ok(functionTips >= 3);
});

test("the real prices show up (export, voices, avatars)", () => {
  assert.match(tipText("editor.export"), new RegExp(`${creditPrices.DOWNLOAD_PER_MINUTE} credit per started minute`));
  assert.match(tipText("editor.tab.voiceover"), new RegExp(`${creditPrices.PREMIUM_VOICE_PER_100_CHARS} credits per 100`));
  assert.match(tipText("editor.tab.avatar"), new RegExp(`${creditPrices.AVATAR_PER_MINUTE} credits per minute`));
  assert.equal(tipText("nope"), null);
});

test("tips stay short", () => {
  for (const id of Object.keys(TIPS)) assert.ok(tipText(id).length <= 190, `${id} is ${tipText(id).length} chars`);
});

test("no per-clip tooltips on the timeline", () => {
  const seq = fs.readFileSync(path.join(SRC, "components/SequencerPanel.jsx"), "utf8");
  const clip = seq.slice(seq.indexOf("title={`${displayLabel}"), seq.indexOf("title={`${displayLabel}") + 200);
  assert.ok(!/data-tip/.test(clip), "a clip block must not carry data-tip");
  assert.ok(!/data-tip/.test(fs.readFileSync(path.join(SRC, "components/Timeline.jsx"), "utf8")));
});

test("the tooltip layer implements Escape and aria-describedby", () => {
  const layer = fs.readFileSync(path.join(SRC, "components/TipLayer.jsx"), "utf8");
  assert.match(layer, /key === "Escape"/);
  assert.match(layer, /aria-describedby/);
  assert.match(layer, /role="tooltip"/);
  assert.match(layer, /pointerType === "touch"/);
});

test("position: above the control when there is room, below when not, always inside the screen", () => {
  const vp = { width: 1000, height: 800 };
  const size = { w: 200, h: 40 };
  const mid = computeTipPosition({ top: 400, bottom: 430, left: 400, width: 100 }, size, vp);
  assert.equal(mid.placement, "top");
  assert.equal(mid.top, 400 - TIP_GAP - 40);
  assert.equal(mid.left, 400 + 50 - 100);
  const nearTop = computeTipPosition({ top: 10, bottom: 40, left: 400, width: 100 }, size, vp);
  assert.equal(nearTop.placement, "bottom");
  assert.equal(nearTop.top, 40 + TIP_GAP);
  const leftEdge = computeTipPosition({ top: 400, bottom: 430, left: 0, width: 20 }, size, vp);
  assert.equal(leftEdge.left, TIP_MARGIN);
  const rightEdge = computeTipPosition({ top: 400, bottom: 430, left: 990, width: 10 }, size, vp);
  assert.equal(rightEdge.left, 1000 - 200 - TIP_MARGIN);
  const bottomEdge = computeTipPosition({ top: 5, bottom: 790, left: 100, width: 50 }, size, vp);
  assert.ok(bottomEdge.top <= 800 - 40 - TIP_MARGIN && bottomEdge.top >= TIP_MARGIN);
});

test("tipTarget finds the nearest data-tip ancestor", () => {
  const child = { closest: (sel) => (sel === "[data-tip]" ? "BTN" : null) };
  assert.equal(tipTarget(child), "BTN");
  assert.equal(tipTarget(null), null);
  assert.equal(tipTarget({}), null);
});
