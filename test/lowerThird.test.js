import { test } from "node:test";
import assert from "node:assert/strict";
import { lowerThirdSvg, lowerThirdClip, lowerThirdChanges } from "../src/utils/lowerThird.js";

// What the export does with the content (routes/render.js compositeFxItem).
const decode = (c) => decodeURIComponent(c.replace(/^data:image\/svg\+xml;charset=utf-8,/, ""));

test("a new name strip is an overlay the export already understands", () => {
  const c = lowerThirdClip({ ratio: "9:16", playhead: 2, color: "#ff0000" });
  assert.deepEqual([c.trackKey, c.elementType, c.startTime, c.duration], ["fx", "shape", 2, 4]);
  assert.match(decode(c.content), /^<svg .*Your name.*Your job or place.*<\/svg>$/);
  assert.match(decode(c.content), /fill="#ff0000"/);
});

test("editing the words redraws the picture and keeps the rest", () => {
  const c = lowerThirdClip({ ratio: "16:9" });
  const next = lowerThirdChanges(c, { name: "Ana <Cruz> & Co" });
  assert.equal(next.lowerThird.title, "Your job or place");
  assert.match(decode(next.content), /Ana &lt;Cruz&gt; &amp; Co/);
});

test("a long line is squeezed to fit; no title gives a shorter strip", () => {
  assert.doesNotMatch(lowerThirdSvg({ name: "W".repeat(60) }), /textLength=/); // the export ignores it
  assert.ok(Number(/font-size="(\d+)"/.exec(lowerThirdSvg({ name: "W".repeat(60) }))[1]) < 104);
  assert.match(lowerThirdSvg({ name: "Ana" }), /height="180"/);
  assert.match(lowerThirdSvg({ name: "Ana", title: "Pilot" }), /height="280"/);
});

test("a colour that is not a plain hex colour is replaced", () => {
  assert.doesNotMatch(lowerThirdSvg({ name: "A", color: 'red" onload="x' }), /onload/);
});
