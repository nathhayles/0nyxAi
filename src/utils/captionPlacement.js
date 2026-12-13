// Where captions sit in the editor preview. Mirrors the backend's lib/captionPlacement.js so the
// preview and the exported video agree. Only 9:16 has special rules (it is watched inside Reels /
// Shorts / TikTok, which cover the top, the bottom and a right-hand button column); every other
// ratio behaves exactly as before.
//
// The margins are the Instagram/Facebook Reels unsafe zones (percent of the frame), the same numbers
// as the Safe Zone overlay (data/platformSafeZones.js). The preview ALWAYS uses them on 9:16, whether
// or not the overlay is switched on, because the export always does.

export const REELS_SAFE_ZONE = Object.freeze({ top: 11.5, bottom: 21.9, side: 12.5 });

const POSITIONS = new Set(["top", "middle", "bottom"]);

// "center" is an old spelling of "middle". An explicit, valid choice wins; with nothing (or junk)
// set, 9:16 defaults to the middle of the screen and every other ratio to the bottom.
export function resolveCaptionPosition(position, ratio) {
  const p = position === "center" ? "middle" : position;
  if (POSITIONS.has(p)) return p;
  return ratio === "9:16" ? "middle" : "bottom";
}

// CSS placement of the caption box. 9:16: its edge sits on the safe margin. Others: flush, as before.
export function captionPreviewPosition(position, ratio) {
  const pos = resolveCaptionPosition(position, ratio);
  if (pos === "middle") return { top: "50%", transform: "translateY(-50%)" };
  if (ratio === "9:16") return pos === "top" ? { top: `${REELS_SAFE_ZONE.top}%` } : { bottom: `${REELS_SAFE_ZONE.bottom}%` };
  return pos === "top" ? { top: 0 } : { bottom: 0 };
}

// Widest the centred caption may be: 75% on 9:16 leaves 12.5% each side, clear of the button column.
export const captionPreviewMaxWidth = (ratio) => (ratio === "9:16" ? `${100 - 2 * REELS_SAFE_ZONE.side}%` : "92%");

// The caption has its own padding/border. On 9:16 the 75% limit must include them (border-box), or the
// box ends up wider than 75% and its right edge can reach the button column. Elsewhere: the CSS default, as before.
export const captionPreviewBoxSizing = (ratio) => (ratio === "9:16" ? "border-box" : "content-box");

// ── Per-line caption backgrounds (9:16) ──────────────────────────────────────
// The export gives the solid, glass and bubble looks one snug, centred background PER LINE (backend
// lib/captionLines.js): the font's own line box plus a small even padding at the sides, lines touching with no gap
// and no overlap. The preview does the same, so the two match.
export const CAPTION_BOX_PAD_EM = 0.32; // same as the backend's BOX_PAD_EM

const BOX_STYLES = new Set(["normal", "solid", "bold", "crisp", "dark", "glass", "bubble"]);
export const captionPerLineBox = (ratio, style, hasBg) => ratio === "9:16" && !!hasBg && BOX_STYLES.has(style);

// -> { outer, inner } style overrides for the caption's text box and the text inside it, or null when this look keeps
// its old single-box styling. `outer` replaces the box's own background/padding/border (the box itself becomes
// transparent); `inner` is the per-line background: an inline element whose background is repeated on every wrapped
// line (box-decoration-break: clone), with side padding only, and line-height normal so the lines touch.
export function captionBoxPreviewStyles({ ratio, style, bg, blur }) {
  if (!captionPerLineBox(ratio, style, bg && bg !== "transparent")) return null;
  return {
    outer: { background: "transparent", padding: 0, border: "none", borderRadius: 0, backdropFilter: "none", WebkitBackdropFilter: "none", textAlign: "center", lineHeight: "normal" },
    inner: {
      background: bg,
      padding: `0 ${CAPTION_BOX_PAD_EM}em`,
      boxDecorationBreak: "clone",
      WebkitBoxDecorationBreak: "clone",
      borderRadius: 0,
      border: "none",
      ...(blur ? { backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" } : {}),
    },
  };
}
