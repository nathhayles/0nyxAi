// Serving media from our own domain, decided in the browser.
//
// Every uploaded/generated file lives in the R2 bucket and is stored in the database under its r2.dev address
// (LEGACY_MEDIA_BASE). Some networks block r2.dev (a customer's or a hotel's wifi times out on it), so the video, thumbnails
// and voiceover never load. The same bucket is also reachable at a domain of ours (MEDIA_BASE, e.g. media.onyx-reelz.com).
//
// The backend and the database are left alone: they keep storing and checking the legacy address (ownership checks, account
// deletion and publishing all match on it). Only this module translates, at the edge of the app:
//   - API/Supabase JSON responses: legacy address -> media address, so every <img>/<video>/Audio gets the reachable one;
//   - requests going back (a reel being saved, a URL sent for a render): media address -> legacy, so storage stays canonical.
// It stays off only when one real image from the media domain FAILS to load in this browser (probe). A slow answer is not a
// failure: on a slow connection, falling back would mean the r2.dev address, which some of those networks can't reach at all.
// Pure and unit-tested (test/mediaHost.test.js); src/mediaHostInstall.js wires it to window.fetch.

export const LEGACY_MEDIA_BASE = "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev";
// An object that exists in the bucket (the landing page uses it), loaded as an image to prove the media domain works here.
export const PROBE_KEY = "landing/problem-section-illustration.png";

const CACHE_KEY = "onyx.mediaHost.v1";
const trimBase = (s) => String(s || "").trim().replace(/\/+$/, "");
const swap = (text, from, to) => (from && to && typeof text === "string" && text.includes(from) ? text.split(from).join(to) : text);

// probe(url, timeoutMs, onLateError) -> Promise<boolean>: false when the image failed; onLateError covers a failure after that.
export function createMediaHost({
  legacyBase = LEGACY_MEDIA_BASE,
  mediaBase = "",
  probe,
  storage = null,
  now = () => Date.now(),
  okTtlMs = 10 * 60 * 1000,
  failTtlMs = 2 * 60 * 1000,
  probeTimeoutMs = 4000,
} = {}) {
  const legacy = trimBase(legacyBase);
  const media = trimBase(mediaBase);
  const configured = !!(legacy && media && legacy !== media && typeof probe === "function");
  const listeners = new Set();
  let enabled = false;
  let readyPromise = null;

  const read = () => {
    try {
      const v = JSON.parse(storage?.getItem(CACHE_KEY) || "null");
      if (!v || v.media !== media || typeof v.ok !== "boolean" || typeof v.at !== "number") return null;
      return now() - v.at < (v.ok ? okTtlMs : failTtlMs) ? v : null;
    } catch { return null; }
  };
  const write = (ok) => { try { storage?.setItem(CACHE_KEY, JSON.stringify({ media, ok, at: now() })); } catch { /* storage full/blocked: just re-probe next time */ } };
  const set = (ok) => { if (ok !== enabled) { enabled = ok; listeners.forEach((fn) => { try { fn(ok); } catch { /* a listener must not break the others */ } }); } };

  const cached = configured ? read() : null;
  if (cached) { enabled = cached.ok; readyPromise = Promise.resolve(cached.ok); }

  const host = {
    configured,
    legacyBase: legacy,
    mediaBase: media,
    isEnabled: () => enabled,
    // Resolves once with whether the media domain is usable here. The probe runs once per page (and once per cache lifetime).
    ready() {
      if (!configured) return Promise.resolve(false);
      if (!readyPromise) {
        readyPromise = Promise.resolve()
          .then(() => probe(`${media}/${PROBE_KEY}`, probeTimeoutMs, () => { write(false); set(false); }))
          .then((ok) => !!ok, () => false)
          .then((ok) => { write(ok); set(ok); return ok; });
      }
      return readyPromise;
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    // Text/URL helpers: no-ops unless the media domain is usable.
    toMedia: (text) => (enabled ? swap(text, legacy, media) : text),
    toLegacy: (text) => swap(swap(text, media, legacy), encodeURIComponent(media), encodeURIComponent(legacy)),
    // A fetch() response from our own API/Supabase: JSON bodies get their legacy addresses swapped; anything else is untouched.
    async translateResponse(res) {
      try {
        if (!enabled) return res;
        const ct = res.headers.get("content-type") || "";
        if (!/json/i.test(ct)) return res;
        if (Number(res.headers.get("content-length") || 0) > 20 * 1024 * 1024) return res;
        const text = await res.clone().text();
        if (!text.includes(legacy)) return res;
        const headers = new Headers(res.headers);
        headers.delete("content-length");
        headers.delete("content-encoding");
        return new Response(swap(text, legacy, media), { status: res.status, statusText: res.statusText, headers });
      } catch { return res; }
    },
  };
  return host;
}

// fetch() wrapper. `isOurs(url)` says which requests carry our own data (same origin, Supabase); anything else is passed through
// untouched (third-party APIs, direct-to-storage uploads). A Request object, FormData or Blob body is passed through as is.
export function wrapFetch(host, originalFetch, isOurs) {
  return async function mediaAwareFetch(input, init) {
    if (!host.configured) return originalFetch(input, init);
    let url = null;
    try { url = typeof input === "string" ? input : input instanceof URL ? input.href : null; } catch { url = null; }
    if (!url || !isOurs(url)) return originalFetch(input, init);
    const on = await host.ready();
    if (!on) return originalFetch(input, init);
    const nextInit = init && typeof init.body === "string" ? { ...init, body: host.toLegacy(init.body) } : init;
    const res = await originalFetch(host.toLegacy(url), nextInit);
    return host.translateResponse(res);
  };
}

// A real image load. A DNS failure or an HTTP error page reads as false. No answer within the timeout reads as true (slow, not
// broken), and if that load then errors, onLateError turns the switch off again.
export function imageProbe(url, timeoutMs = 4000, onLateError = () => {}, ImageCtor = globalThis.Image) {
  return new Promise((resolve) => {
    if (typeof ImageCtor !== "function") return resolve(false);
    let done = false;
    let timedOut = false;
    const finish = (ok) => { if (!done) { done = true; clearTimeout(timer); resolve(ok); } };
    const img = new ImageCtor();
    const timer = setTimeout(() => { timedOut = true; finish(true); }, timeoutMs);
    img.onload = () => finish(img.naturalWidth > 0 || img.width > 0);
    img.onerror = () => (timedOut ? onLateError() : finish(false));
    img.src = `${url}?probe=1`;
  });
}
