// Karaoke caption blocks. The export (backend routes/render.js burnKaraokeCaptions) shows the narration's words in blocks of
// KARAOKE_BLOCK_SIZE, one block on screen at a time, each block in its own background box. This file is the single place the
// editor preview and the Styles panel work out the same blocks and the same block colours, so they match the export.
//
// Scene fields:
//   caption_block_auto    true  -> blocks that have no colour of their own cycle through KARAOKE_BLOCK_PALETTE
//   caption_block_colors  array -> colour picked for block i (null / "" / missing = "not picked")
// Neither set (every reel made before this existed): one colour for all blocks, exactly as before.

export const KARAOKE_BLOCK_SIZE = 6; // same as the backend's lineSize in burnKaraokeCaptions

// Dark enough for the white caption text; the first is the old default black so a reel looks familiar until the second block.
export const KARAOKE_BLOCK_PALETTE = Object.freeze(["#000000", "#7c3aed", "#0369a1", "#be123c", "#15803d", "#b45309"]);

const HEX6 = /^#[0-9a-f]{6}$/i;

// words -> [{ index, words, start, end }]. Words are the scene's word_timestamps ({ word, start, end }).
export function chunkKaraokeWords(words, size = KARAOKE_BLOCK_SIZE) {
  const list = Array.isArray(words) ? words : [];
  const blocks = [];
  for (let i = 0; i < list.length; i += size) {
    const ws = list.slice(i, i + size);
    blocks.push({ index: blocks.length, firstWord: i, words: ws, start: ws[0].start, end: ws[ws.length - 1].end });
  }
  return blocks;
}

// The block on screen at `offset` (seconds into the voice file): the block whose first word has started and whose last word has not
// finished, as the export draws it. null offset (no voice playing here) -> the first block, so the style can still be seen while editing.
// Between blocks, and before the first / after the last: -1 (nothing), as in the export.
export function activeBlockIndex(blocks, offset) {
  if (!blocks.length) return -1;
  if (offset == null) return 0;
  for (const b of blocks) if (offset >= b.start && offset <= b.end) return b.index;
  return -1;
}

export const blockColoursActive = (scene) => !!scene && (scene.caption_block_auto === true || (Array.isArray(scene.caption_block_colors) && scene.caption_block_colors.some((c) => HEX6.test(String(c ?? "")))));

// The colour of block `index`: the picked one, else the palette (when auto is on), else null = "use the scene's single background".
export function blockColourFor(scene, index) {
  const picked = scene?.caption_block_colors?.[index];
  if (HEX6.test(String(picked ?? ""))) return picked.toLowerCase();
  if (scene?.caption_block_auto === true) return KARAOKE_BLOCK_PALETTE[index % KARAOKE_BLOCK_PALETTE.length];
  return null;
}

// New caption_block_colors array with block `index` set to `colour` (a #rrggbb string) or cleared (null).
export function withBlockColour(colors, index, colour) {
  const next = Array.isArray(colors) ? colors.slice() : [];
  while (next.length <= index) next.push(null);
  next[index] = colour && HEX6.test(colour) ? colour.toLowerCase() : null;
  return next;
}

// ── Spoken-word fill ─────────────────────────────────────────────────────────
// scene.caption_highlight_fill === true: the word being spoken sits on a pill in the highlight colour
// (scene / brand caption_highlight_color) instead of only changing its text colour. The text on the pill is black or white,
// whichever reads better on that colour, so a yellow pill never carries yellow text. Mirrored by the backend's lib/captionBlocks.js.
export const HIGHLIGHT_DEFAULT = "#ffe566";

// "#000000" or "#ffffff" for text on `bg` (#rgb / #rrggbb; anything else is treated as the default highlight yellow).
export function contrastText(bg) {
  let h = String(bg ?? "").trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.replace(/(.)/g, "$1$1");
  if (!/^[0-9a-f]{6}$/i.test(h)) h = HIGHLIGHT_DEFAULT.slice(1);
  const [r, g, b] = [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.4 ? "#000000" : "#ffffff";
}
