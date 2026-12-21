// Editor preview: starting a clip's <audio> element and remembering a failure so the per-frame sync loop doesn't retry (and log) 60x/s.
// A play() rejected with AbortError only means "interrupted by a pause()/seek"; that is NOT a failure and must not be remembered, or one
// race silences the clip until the page is reloaded. Real failures (a source that won't load, autoplay refused) are remembered, and the
// remembered flag is cleared on the user's next play action (clearPlayFailed).
export function playClipElement(el, { clipId, src, log = console.error } = {}) {
  let p;
  try { p = el.play(); } catch (err) { p = Promise.reject(err); }
  return Promise.resolve(p).catch((err) => {
    if (err?.name === "AbortError") return;
    el.dataset.playFailed = "1";
    log(`[preview] play() failed for audio clip ${clipId} (src ${src}):`, err);
  });
}

// `elements`: the Map of clip id -> <audio> element the editor keeps.
export function clearPlayFailed(elements) {
  elements?.forEach?.((el) => { if (el?.dataset) delete el.dataset.playFailed; });
}

// A logger that says each key once (e.g. once per clip per session).
export function makeWarnOnce(log = console.warn) {
  const seen = new Set();
  return (key, message) => {
    if (seen.has(key)) return;
    seen.add(key);
    log(`[preview] ${key}: ${message}`);
  };
}
