// Wires utils/mediaHost.js into the running app. Imported FIRST in main.jsx, before the Supabase client is created (that client
// keeps the fetch it finds when it is built, so the wrapper has to be in place by then).
//
// VITE_MEDIA_BASE: the domain that serves the R2 bucket. Unset -> https://media.onyx-reelz.com; set to an empty string to
// turn the feature off. It only takes effect where a probe image from that domain loads (see utils/mediaHost.js).
import { createMediaHost, wrapFetch, imageProbe } from "./utils/mediaHost.js";

const MEDIA_BASE = import.meta.env.VITE_MEDIA_BASE ?? "https://media.onyx-reelz.com";

function safeStorage() {
  try { return window.sessionStorage; } catch { return null; }
}

export const mediaHost = createMediaHost({ mediaBase: MEDIA_BASE, probe: imageProbe, storage: safeStorage() });

function originOf(u) {
  try { return new URL(u, window.location.href).origin; } catch { return null; }
}

if (typeof window !== "undefined" && typeof window.fetch === "function" && mediaHost.configured && !window.__onyxMediaHostInstalled) {
  window.__onyxMediaHostInstalled = true;
  const ours = new Set([window.location.origin]);
  for (const v of [import.meta.env.VITE_API_URL, import.meta.env.VITE_SUPABASE_URL]) {
    const o = v ? originOf(v) : null;
    if (o) ours.add(o);
  }
  window.fetch = wrapFetch(mediaHost, window.fetch.bind(window), (url) => ours.has(originOf(url)));
  mediaHost.ready(); // start the probe now; requests wait for it (at most its timeout) only the first time
}
