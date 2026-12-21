// The page's real H1 text (tags removed, entities left as the renderer wrote them, so it is already safe HTML), taken from its prerendered body. null when the body has none.
export function firstH1(html) {
  const m = String(html || "").match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const text = m ? m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() : "";
  return text || null;
}

// Some scanners (Bing Site Scan flagged 31 pages "H1 tag missing") do not read <noscript>, where the prerendered body lives. So that H1 is
// also placed in the raw HTML inside #root, hidden. React's createRoot clears #root's children when the app mounts, so a visitor never
// sees it, and nothing hydrates against it. Returns the new #root element: the empty one when there is no H1.
export function rootWithHiddenH1(bodyHtml) {
  const h1 = firstH1(bodyHtml);
  return h1 ? `<div id="root"><div hidden data-prerender="h1"><h1>${h1}</h1></div></div>` : '<div id="root"></div>';
}
