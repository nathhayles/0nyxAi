// Run with: npm test
// Karaoke blocks: the preview and the Styles panel use the export's block size and one colour rule per block
// (backend test/karaoke-block-colours.test.js measures the export's frames).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  KARAOKE_BLOCK_SIZE, KARAOKE_BLOCK_PALETTE, chunkKaraokeWords, activeBlockIndex, blockColourFor, blockColoursActive, withBlockColour,
} from "../src/utils/captionBlocks.js";

const words = (n, step = 0.5) => Array.from({ length: n }, (_, i) => ({ word: `w${i}`, start: i * step, end: i * step + step * 0.9 }));

test("blocks are 6 words, like the export, with the last block short", () => {
  assert.equal(KARAOKE_BLOCK_SIZE, 6);
  const b = chunkKaraokeWords(words(14));
  assert.deepEqual(b.map((x) => x.words.length), [6, 6, 2]);
  assert.deepEqual(b.map((x) => x.firstWord), [0, 6, 12]);
  assert.equal(b[1].start, 3);
  assert.ok(Math.abs(b[2].end - (13 * 0.5 + 0.45)) < 1e-9);
  assert.deepEqual(chunkKaraokeWords(null), []);
});

test("the block on screen: inside it, nothing between blocks, the first block when no voice is playing", () => {
  const b = chunkKaraokeWords(words(12));
  assert.equal(activeBlockIndex(b, 0.1), 0);
  assert.equal(activeBlockIndex(b, 3.2), 1);
  assert.equal(activeBlockIndex(b, 2.97), -1); // after block 0 ends (2.95), before block 1 starts (3)
  assert.equal(activeBlockIndex(b, 99), -1);
  assert.equal(activeBlockIndex(b, null), 0);
  assert.equal(activeBlockIndex([], 1), -1);
});

test("block colour: the pick, else the palette when auto is on, else null (the scene's single background)", () => {
  assert.equal(blockColourFor({}, 0), null);
  assert.equal(blockColourFor({ caption_block_auto: true }, 1), KARAOKE_BLOCK_PALETTE[1]);
  assert.equal(blockColourFor({ caption_block_auto: true }, KARAOKE_BLOCK_PALETTE.length), KARAOKE_BLOCK_PALETTE[0]);
  assert.equal(blockColourFor({ caption_block_auto: true, caption_block_colors: [null, "#FF8800"] }, 1), "#ff8800");
  assert.equal(blockColourFor({ caption_block_colors: ["#112233"] }, 0), "#112233");
  assert.equal(blockColourFor({ caption_block_colors: ["red"] }, 0), null); // only #rrggbb is read
  assert.equal(blockColoursActive({}), false);
  assert.equal(blockColoursActive({ caption_block_auto: true }), true);
  assert.equal(blockColoursActive({ caption_block_colors: [null, "#112233"] }), true);
});

test("withBlockColour sets and clears one block without touching the others or the input", () => {
  const a = [null, "#111111"];
  const b = withBlockColour(a, 3, "#ABCDEF");
  assert.deepEqual(b, [null, "#111111", null, "#abcdef"]);
  assert.deepEqual(a, [null, "#111111"]);
  assert.deepEqual(withBlockColour(b, 1, null), [null, null, null, "#abcdef"]);
  assert.deepEqual(withBlockColour(undefined, 0, "#000000"), ["#000000"]);
});

const editor = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
const review = await readFile(new URL("../src/pages/Review.jsx", import.meta.url), "utf8");
const panel = await readFile(new URL("../src/components/StylesPanel.jsx", import.meta.url), "utf8");

test("the export request and the Review payload carry the block colour fields", () => {
  for (const src of [editor, review]) {
    assert.match(src, /caption_block_auto/);
    assert.match(src, /caption_block_colors/);
  }
});
test("the editor paints the active block's colour behind the caption", () => {
  assert.match(editor, /blockColourFor\(captionScene, kActive\)/);
  assert.match(editor, /background: kBlockBg \|\| cBg/);
});
test("choosing the Karaoke style turns automatic block colours on; the Custom tab lists the blocks with a colour picker each", () => {
  assert.match(panel, /caption_block_auto: !!style\.karaoke/);
  assert.match(panel, /data-testid="karaoke-block-colours"/);
  assert.match(panel, /Block \$\{b\.index \+ 1\} background colour/);
});

// ── spoken-word fill ──
import { contrastText } from "../src/utils/captionBlocks.js";
test("contrastText: dark text on light fills, light text on dark fills; junk reads as the default yellow", () => {
  assert.equal(contrastText("#ffe566"), "#000000");
  assert.equal(contrastText("#ffffff"), "#000000");
  assert.equal(contrastText("#fff"), "#000000");
  assert.equal(contrastText("#000000"), "#ffffff");
  assert.equal(contrastText("#7c3aed"), "#ffffff");
  assert.equal(contrastText("#00ff00"), "#000000");
  assert.equal(contrastText("not a colour"), "#000000");
});
test("the spoken word's pill: preview, payloads and the Styles toggle are wired", () => {
  assert.match(editor, /caption_highlight_fill === true/);
  assert.match(editor, /contrastText\(highlightColor\)/);
  assert.match(review, /caption_highlight_fill/);
  assert.match(panel, /caption_highlight_fill: !!style\.karaoke/);
  assert.match(panel, /data-testid="karaoke-highlight-fill"/);
});
