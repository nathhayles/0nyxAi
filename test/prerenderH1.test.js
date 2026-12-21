// Run with: node --test test/prerenderH1.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { firstH1, rootWithHiddenH1 } from "../scripts/prerender-h1.mjs";

test("firstH1 takes the first h1 as plain text", () => {
  assert.equal(firstH1("<p>x</p><h1>Hello <em>there</em></h1><h1>Second</h1>"), "Hello there");
  assert.equal(firstH1('<h1 class="a">  Spaced \n out </h1>'), "Spaced out");
});
test("no h1, or an empty one, is null", () => {
  assert.equal(firstH1("<h2>Only h2</h2>"), null);
  assert.equal(firstH1("<h1> </h1>"), null);
  assert.equal(firstH1(null), null);
});
test("the root keeps its id and holds the hidden h1; text is escaped", () => {
  const root = rootWithHiddenH1("<h1>Cats &amp; dogs <b>&lt;x&gt;</b></h1>");
  assert.match(root, /^<div id="root"><div hidden data-prerender="h1"><h1>.*<\/h1><\/div><\/div>$/);
  assert.ok(!root.includes("<b>"));
  assert.ok(root.includes("<h1>Cats &amp; dogs &lt;x&gt;</h1>"), "entities stay escaped exactly once: " + root);
});
test("a body with no h1 leaves #root empty, as before", () => {
  assert.equal(rootWithHiddenH1("<p>no heading</p>"), '<div id="root"></div>');
});
