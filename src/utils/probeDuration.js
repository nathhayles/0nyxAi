// How long a video file is, read from its metadata in the browser (nothing is downloaded beyond the header).
// "Never stretch a clip past its source" needs this: the timeline only stores how much of a file a scene plays,
// not how long the file is. null = could not be read (the scene is then never made longer).
const cache = new Map();

export function probeMediaDuration(src, { timeoutMs = 8000, createVideo = () => document.createElement("video") } = {}) {
  if (!src) return Promise.resolve(null);
  if (cache.has(src)) return Promise.resolve(cache.get(src));
  return new Promise((resolve) => {
    let v;
    try { v = createVideo(); } catch { resolve(null); return; }
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { v.removeAttribute("src"); v.load?.(); } catch { /* ignore */ }
      if (value != null) cache.set(src, value);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () => finish(Number.isFinite(v.duration) && v.duration > 0 && v.duration !== Infinity ? v.duration : null);
    v.onerror = () => finish(null);
    v.src = src;
  });
}

// Probe many, a few at a time. -> { [key]: seconds | null }
export async function probeAll(items, { concurrency = 4, probe = probeMediaDuration } = {}) {
  const out = {};
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      out[item.key] = await probe(item.src);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return out;
}
