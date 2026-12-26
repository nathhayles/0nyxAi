import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { transformWithEsbuild } from "vite";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Renders the real component: a missing import compiles and builds, and only
// fails when the screen opens.
test("the Presenter review renders and says the analysis fee is already charged", async () => {
  const source = fileURLToPath(new URL("../src/components/TalkingPresenterReview.jsx", import.meta.url));
  const { code } = await transformWithEsbuild(fs.readFileSync(source, "utf8"), source, { jsx: "automatic" });
  const tmp = new URL("../src/components/.tpr-under-test.mjs", import.meta.url);
  fs.writeFileSync(tmp, code);
  try {
    const { default: Review } = await import(tmp.href);
    const html = renderToStaticMarkup(h(Review, {
      review: { scenes: [], totalCost: 100 }, videoModelLabel: "HappyWan", credits: 500,
      onToggle() {}, onConfirm() {}, onCancel() {},
    }));
    assert.match(html, /4-credit script analysis/);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
});
