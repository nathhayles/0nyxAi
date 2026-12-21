// Caption background opacity (0-100% slider). One place for the colour maths, used by the editor preview, the Styles panel slider
// and the export payload (scene.caption_bg_alpha, 0..1, read by routes/render.js captionBgAlpha()).
// "Never chosen" is null/undefined: every function then returns the colour exactly as it was, so existing reels look the same.

export function parseColor(css) {
  const s = String(css ?? "").trim().toLowerCase();
  let m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : parseFloat(m[4]) };
  m = s.match(/^#([0-9a-f]{3})$/);
  if (m) return { r: parseInt(m[1][0] + m[1][0], 16), g: parseInt(m[1][1] + m[1][1], 16), b: parseInt(m[1][2] + m[1][2], 16), a: 1 };
  m = s.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/);
  if (m) return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16), a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
  return null;
}

// Same rule as the backend's captionBgAlpha(): a number clamps to 0..1, anything else means "never chosen".
export function clampAlpha(v) {
  if (v === null || v === undefined || v === "" || typeof v === "boolean") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : null;
}

// The colour at the chosen opacity. Transparent / unreadable colours and "not chosen" come back unchanged.
export function withAlpha(css, alpha) {
  const a = clampAlpha(alpha);
  if (a === null) return css;
  const c = parseColor(css);
  if (!c) return css;
  return `rgba(${c.r},${c.g},${c.b},${a})`;
}

// The opacity the EXPORT draws for a background colour today: rgba's own alpha; 82% for a hex colour (what the colour picker
// makes; routes/render.js buildBoxColor); #rrggbbaa its own alpha digits; 1 for rgb() without alpha; 0 for transparent / unreadable.
export const HEX_EXPORT_ALPHA = 0.82;
const isHex8 = (css) => /^\s*#[0-9a-f]{8}\s*$/i.test(String(css ?? ""));
export function bgAlphaOf(css) {
  if (isHex8(css)) return parseColor(css)?.a ?? 0;                    // #rrggbbaa: its own alpha digits
  if (/^\s*#/.test(String(css ?? ""))) return parseColor(css) ? HEX_EXPORT_ALPHA : 0;
  const c = parseColor(css);
  return c ? c.a : 0;
}

// The colour the editor preview paints: the chosen opacity if there is one, else the colour as the export draws it
// (a hex colour at 82%, so preview, slider and export agree). Other colours come back untouched.
export function previewBg(css, alpha) {
  if (clampAlpha(alpha) !== null) return withAlpha(css, alpha);
  if (isHex8(css)) return css;
  if (/^\s*#/.test(String(css ?? "")) && parseColor(css)) return withAlpha(css, HEX_EXPORT_ALPHA);
  return css;
}

// The caption styles whose export draws a background box (karaoke only once an opacity is chosen).
export const CAPTION_STYLES_WITH_BG = new Set(["normal", "solid", "bold", "glass", "dark", "crisp", "karaoke", "bubble"]);
export function styleHasBg(styleId, bgColor) {
  if (!CAPTION_STYLES_WITH_BG.has(styleId || "normal")) return false;
  return String(bgColor ?? "").trim().toLowerCase() !== "transparent";
}
