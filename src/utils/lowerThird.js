// The lower third (name and title strip). It is drawn as ONE SVG picture on the FX track: the preview shows that
// picture and the export rasterises the same one (routes/render.js compositeFxItem), so the two match.
const W = 1600, PAD = 56, BAR = 24, MAX_TEXT = W - BAR - PAD * 2;
// Fonts the export server has come first.
const FONT = "'Noto Sans','Liberation Sans',Arial,sans-serif";
export const LOWER_THIRD_SECONDS = 4;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
const clean = (s) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 60);
const safeColor = (c) => (/^#[0-9a-fA-F]{6}$/.test(c || "") ? c : "#22d3ee");

export function lowerThirdSvg({ name, title, color } = {}) {
  const n = clean(name), t = clean(title);
  // A line too long for the strip gets a smaller font. (Squeezing it with textLength showed in the editor but not in
  // the export, which cut the end off.) Estimated widths: capitals are much wider than small letters.
  const width = (text, size) => [...text].reduce((w, ch) => w + (/[MW]/.test(ch) ? 0.95 : /[A-Z0-9]/.test(ch) ? 0.72 : /[ .,:;'!il]/.test(ch) ? 0.32 : 0.58), 0) * size;
  const fit = (text, size) => Math.min(size, Math.floor(size * MAX_TEXT / (width(text, size) || 1)));
  const ns = fit(n, 104), ts = fit(t, 64);
  const boxW = Math.min(W - BAR, Math.max(width(n, ns), width(t, ts), 320) + PAD * 2);
  const h = t ? 280 : 180;
  const line = (text, y, size, weight, fill) => text
    ? `<text x="${BAR + PAD}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(text)}</text>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}">`
    + `<rect x="${BAR}" width="${boxW}" height="${h}" fill="#000000" fill-opacity="0.72"/>`
    + `<rect width="${BAR}" height="${h}" fill="${safeColor(color)}"/>`
    + line(n, t ? 134 : 126, ns, 700, "#ffffff")
    + line(t, 232, ts, 400, "#e2e8f0")
    + `</svg>`;
}

export const lowerThirdContent = (fields) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(lowerThirdSvg(fields))}`;

// Where it starts: low and to the left, above the area phone apps cover on a tall video.
export function lowerThirdPlacement(ratio) {
  if (ratio === "16:9") return { xPct: 27, yPct: 82, sizePct: 46 };
  if (ratio === "1:1") return { xPct: 38, yPct: 80, sizePct: 66 };
  return { xPct: 45, yPct: 68, sizePct: 80 };
}

// A new lower third clip's fields (for makeClip).
export function lowerThirdClip({ ratio, playhead, color }) {
  const fields = { name: "Your name", title: "Your job or place", color: safeColor(color) };
  return {
    trackKey: "fx", type: "fx", elementType: "shape", label: "Name strip",
    startTime: playhead || 0, duration: LOWER_THIRD_SECONDS, trimStart: 0, trimEnd: LOWER_THIRD_SECONDS,
    lowerThird: fields, content: lowerThirdContent(fields), ...lowerThirdPlacement(ratio),
  };
}

// The changes for editing its words or colour: the picture is redrawn from them.
export function lowerThirdChanges(clip, changes) {
  const fields = { ...clip.lowerThird, ...changes };
  return { lowerThird: fields, content: lowerThirdContent(fields) };
}
