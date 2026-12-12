import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import TipWrap from "../src/components/TipWrap.js";
import { TIPS } from "../src/data/tooltips.js";

// TipWrap: one shared place that makes a tip work on a control that can be disabled.
// Some browsers don't deliver pointer events to a disabled control, so while it is
// disabled the tip moves to a wrapping <span> and the control ignores the pointer.
// It reads `disabled` from the child, so the condition is stated once, on the control.
const render = (el) => renderToStaticMarkup(el);
const count = (s, needle) => s.split(needle).length - 1;

test("enabled control: the tip stays on the control itself, no wrapper", () => {
  const html = render(h(TipWrap, { tip: "editor.upload" }, h("button", { className: "c", "aria-label": "Upload" }, "Up")));
  assert.equal(html, '<button class="c" aria-label="Upload" data-tip="editor.upload">Up</button>');
});

test("disabled control: a span carries the tip, the control ignores the pointer and keeps its other attributes", () => {
  const html = render(h(TipWrap, { tip: "editor.upload" }, h("button", { className: "c", "aria-label": "Upload", disabled: true }, "Up")));
  assert.match(html, /^<span data-tip="editor\.upload" style="display:inline-flex;flex-shrink:0"><button /);
  assert.match(html, /disabled=""/);
  assert.match(html, /style="pointer-events:none"/);
  assert.match(html, /class="c"/);
  assert.match(html, /aria-label="Upload"/);
  assert.equal(count(html, "data-tip="), 1, "the tip is on exactly one element");
});

test("the child's own inline style is kept next to pointer-events:none", () => {
  const html = render(h(TipWrap, { tip: "x.y" }, h("button", { disabled: true, style: { width: "100%", background: "red" } }, "g")));
  assert.match(html, /style="width:100%;background:red;pointer-events:none"/);
});

test("wrapperStyle changes the wrapper's layout (a full-width control gets a full-width wrapper)", () => {
  const html = render(h(TipWrap, { tip: "x.y", wrapperStyle: { display: "block", width: "100%" } }, h("button", { disabled: true }, "g")));
  assert.match(html, /^<span data-tip="x\.y" style="display:block;flex-shrink:0;width:100%">/);
});

test("disabled is read from the child: false / missing means no wrapper", () => {
  for (const props of [{ disabled: false }, {}, { disabled: undefined }]) {
    const html = render(h(TipWrap, { tip: "x.y" }, h("button", props, "g")));
    assert.ok(html.startsWith("<button"), JSON.stringify(props));
    assert.equal(count(html, "data-tip="), 1);
  }
});

test("no tip: the control is returned untouched, disabled or not", () => {
  for (const disabled of [true, false]) {
    const child = h("button", { disabled }, "g");
    assert.equal(TipWrap({ tip: undefined, children: child }), child);
  }
});

test("works for selects, inputs and textareas, not only buttons", () => {
  for (const tag of ["select", "input", "textarea"]) {
    const off = render(h(TipWrap, { tip: "x.y" }, h(tag, { disabled: true })));
    assert.match(off, new RegExp(`^<span data-tip="x\\.y"[^>]*><${tag}[^>]*disabled=""`), tag);
    const on = render(h(TipWrap, { tip: "x.y" }, h(tag, {})));
    assert.match(on, new RegExp(`^<${tag}[^>]*data-tip="x\\.y"`), tag);
  }
});

test("event handlers and keys on the control survive the wrap", () => {
  const onClick = () => {};
  const wrapped = TipWrap({ tip: "x.y", children: h("button", { key: "k", onClick, disabled: true }, "g") });
  assert.equal(wrapped.type, "span");
  assert.equal(wrapped.props.children.props.onClick, onClick);
  assert.equal(wrapped.props.children.key, "k");
});

// ── guard over the real source ────────────────────────────────────────────────
const SRC = path.resolve("src");
function walk(dir, out = []) { for (const f of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, f.name); if (f.isDirectory()) walk(p, out); else if (/\.jsx$/.test(f.name)) out.push(p); } return out; }
// the opening tag that contains index i (braces and quotes inside attribute values are skipped)
function openingTag(src, i) {
  let s = i; while (s > 0 && !(src[s] === "<" && /[A-Za-z]/.test(src[s + 1] || ""))) s--;
  let depth = 0, q = null, e = s;
  for (; e < src.length; e++) {
    const c = src[e];
    if (q) { if (c === q && src[e - 1] !== "\\") q = null; continue; }
    if (depth > 0 && c === "/" && src[e + 1] === "/") { e = src.indexOf("\n", e); continue; }          // a // comment inside an attribute value
    if (depth > 0 && c === "/" && src[e + 1] === "*") { e = src.indexOf("*/", e + 2) + 1; continue; }  // a /* */ comment
    if (depth > 0 && (c === '"' || c === "'" || c === "`")) { q = c; continue; }
    if (c === "{") depth++; else if (c === "}") depth--;
    else if (c === '"' && depth === 0) e = src.indexOf('"', e + 1);
    else if (c === ">" && depth === 0) break;
  }
  return src.slice(s, e + 1);
}
const files = walk(SRC).filter((f) => !f.endsWith("TipLayer.jsx"));

test("guard: no element carries data-tip AND disabled together (it must go through TipWrap)", () => {
  const offenders = [];
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(/data-tip=/g)) {
      const tag = openingTag(src, m.index);
      if (/\bdisabled\b/.test(tag)) offenders.push(`${path.relative(".", f)}:${src.slice(0, m.index).split("\n").length}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test("guard: the controls that can be disabled use TipWrap", () => {
  const read = (p) => fs.readFileSync(path.join(SRC, p), "utf8");
  const expect = [
    ["pages/Create.jsx", ["create.generate"]],
    ["pages/EditorV2.jsx", ["editor.upload"]],
    ["pages/Publish.jsx", ["publish.aiCaption", "publish.variants", "publish.now", "publish.schedule"]],
  ];
  for (const [file, ids] of expect) {
    const src = read(file);
    for (const id of ids) assert.match(src, new RegExp(`<TipWrap tip="${id.replace(".", "\\.")}"`), `${file}: ${id}`);
  }
  assert.match(read("components/SequencerPanel.jsx"), /<TipWrap tip=\{tip\}>/);
});

// A TipWrap only makes sense around something that can be disabled. Wrapping a control that never
// is (like the schedule time input, whose remount-on-blur trick is delicate) adds a layer for nothing.
function openingEnd(src, s) {
  let depth = 0, q = null, e = s;
  for (; e < src.length; e++) {
    const c = src[e];
    if (q) { if (c === q && src[e - 1] !== "\\") q = null; continue; }
    if (depth > 0 && c === "/" && src[e + 1] === "/") { e = src.indexOf("\n", e); continue; }
    if (depth > 0 && c === "/" && src[e + 1] === "*") { e = src.indexOf("*/", e + 2) + 1; continue; }
    if (depth > 0 && (c === '"' || c === "'" || c === "`")) { q = c; continue; }
    if (c === "{") depth++; else if (c === "}") depth--;
    else if (c === '"' && depth === 0) e = src.indexOf('"', e + 1);
    else if (c === ">" && depth === 0) break;
  }
  return e;
}
test("guard: every TipWrap wraps a control that has a disabled attribute", () => {
  const offenders = [];
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(/<TipWrap\b/g)) {
      let c = openingEnd(src, m.index) + 1;
      while (src[c] !== "<") c++;
      const child = src.slice(c, openingEnd(src, c) + 1);
      if (!/\bdisabled\b/.test(child)) offenders.push(`${path.relative(".", f)}:${src.slice(0, m.index).split("\n").length}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test("the schedule time input keeps its tip directly on the element and is never wrapped", () => {
  const publish = fs.readFileSync(path.join(SRC, "pages/Publish.jsx"), "utf8");
  assert.doesNotMatch(publish, /<TipWrap tip="publish\.scheduleTime"/);
  const i = publish.indexOf('data-tip="publish.scheduleTime"');
  assert.ok(i > 0, "the tip is still on the input");
  assert.match(publish.slice(Math.max(0, i - 200), i), /<input\s[^]*$/, "directly on the <input>");
});

test("the Create script box has no tip (its placeholder already explains it) and no orphaned copy", () => {
  const create = fs.readFileSync(path.join(SRC, "pages/Create.jsx"), "utf8");
  assert.doesNotMatch(create, /data-tip="create\.script"/);
  assert.equal("create.script" in TIPS, false);
});
