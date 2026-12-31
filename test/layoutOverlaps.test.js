// The editor's centre menu must not cover its neighbours, and the floating
// Feedback and chat buttons must not cover content on phones.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

test("menu labels collapse from the space the menu really has", () => {
  const css = read("styles/editorPolish.css");
  assert.match(css, /\.onyx-spaces-wrap \{[^}]*container-type: inline-size/);
  assert.match(css, /@container \(max-width: 374px\) \{\s*\.onyx-space span \{ display: none; \}/);
  assert.match(css, /\.onyx-title \{[^}]*text-overflow: ellipsis/);
});

test("on phones the closed help buttons sit in the page, not over it", () => {
  assert.match(read("styles/onyx.css"), /@media \(max-width: 640px\) \{\s*\.onyx-help-closed:not\(\.onyx-help-editor\) \{ position: static !important;/);
  assert.match(read("components/ChatBot.jsx"), /open \? "" : "onyx-help-closed"/);
});

test("the header keeps room for the workspace tabs, and the title and save status give way first", () => {
  const css = read("styles/editorPolish.css"), page = read("pages/EditorV2.jsx");
  assert.match(css, /\.onyx-spaces-wrap \{[^}]*min-width: 235px/);
  assert.match(css, /\.onyx-header > \* \{ flex-shrink: 0; \}/);
  assert.match(css, /\.onyx-header > \.onyx-title, \.onyx-header > \.onyx-saved \{ flex-shrink: 1; min-width: 0; \}/);
  assert.match(css, /@media \(max-width: 1439px\) \{[^@]*\.onyx-wordmark, \.onyx-themelabel \{ display: none; \}/);
  assert.match(css, /@media \(max-width: 1279px\) \{[^@]*\.onyx-hlabel \{ display: none; \}/);
  for (const name of ["onyx-wordmark", "onyx-themelabel", "onyx-saved", "onyx-hlabel"]) assert.ok(page.includes(name), name);
  // a button that loses its words keeps its name
  assert.match(page, /data-tip="editor\.save"[^>]*aria-label="Save"/);
  assert.match(page, /aria-label="Share"/);
});
