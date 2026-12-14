// The network half of "use my own recording" (kept out of ownRecording.js so that stays pure and testable).
import { getAuthHeaders } from "./auth.js";
import { transcribeWordsBody } from "./voiceoverWords.js";

// How long an audio file is, read from its metadata in the browser. 0 when it cannot be read.
export function probeAudioSeconds(src) {
  return new Promise((resolve) => {
    const a = new Audio();
    a.preload = "metadata";
    const done = (v) => { a.onloadedmetadata = a.onerror = null; resolve(Number.isFinite(v) && v > 0 && v !== Infinity ? v : 0); };
    a.onloadedmetadata = () => done(a.duration);
    a.onerror = () => done(0);
    setTimeout(() => done(0), 10000);
    a.src = src;
  });
}

// Uploads a recording as assetType "voice" (backend routes/mediaList.js); -> { url, name }.
export async function uploadOwnRecording(file, brandId) {
  const form = new FormData();
  form.append("files", file);
  form.append("assetType", "voice");
  if (brandId) form.append("brandId", brandId);
  const res = await fetch("/api/media/upload", { method: "POST", headers: await getAuthHeaders(), body: form });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.files?.[0]?.url) throw new Error(json?.error || `Upload failed (${res.status})`);
  return { url: json.files[0].url, name: json.files[0].name || file.name };
}

// Previously uploaded recordings, newest first as the server lists them.
export async function listOwnRecordings() {
  const res = await fetch("/api/media?assetType=voice", { cache: "no-store", headers: await getAuthHeaders() });
  const data = await res.json().catch(() => []);
  const items = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
  return items.filter((i) => i?.url && i.type === "audio").map((i) => ({ url: i.url, name: i.name || String(i.url).split("/").pop() }));
}

// Word timings for karaoke captions, aligned to the narration; null when unavailable (too long, too big...).
export async function fetchWordTimings(url, narration) {
  const res = await fetch("/api/tts/transcribe-words", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await getAuthHeaders()) },
    body: JSON.stringify(transcribeWordsBody(url, narration)),
  });
  const data = await res.json().catch(() => ({}));
  return res.ok && Array.isArray(data?.words) && data.words.length ? data.words : null;
}
