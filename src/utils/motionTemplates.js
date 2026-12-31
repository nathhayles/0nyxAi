// Talking to /api/motion-templates, and the small decisions the screen makes.
import { getAuthHeaders } from "./auth.js";

const BASE = "/api/motion-templates";
const defaults = { fetchFn: (...a) => fetch(...a), getHeaders: getAuthHeaders };

const credit = (n) => (n === 1 ? "1 credit" : `${n} credits`);
export const priceText = ({ credits, standardCredits, free }) =>
  free ? `Free for your account (others pay ${credit(standardCredits)}).` : `This render costs ${credit(credits)}, taken when you confirm and refunded if it fails.`;
export const confirmText = ({ credits, free }) => (free ? "Render (free)" : `Render for ${credit(credits)}`);

// confirmCredits present = a real render; absent = the free preview (which needs no sound).
export function buildForm({ template, button = "", label = "", headline, price, url = "", brandColor, images, logo, audio, video, videoStart, brandId }, { confirmCredits } = {}) {
  const form = new FormData();
  if (template === "endcard") {   // no pictures, sound or video of its own
    for (const [key, value] of Object.entries({ template, headline, button, url, brandColor })) form.set(key, value);
    if (brandId) form.set("brandId", brandId);
    if (logo) form.set("logo", logo);
    if (confirmCredits != null) form.set("confirmCredits", String(confirmCredits));
    return form;
  }
  if (template === "hook") {   // one optional background picture
    for (const [key, value] of Object.entries({ template, headline, label, brandColor })) form.set(key, value);
    if (brandId) form.set("brandId", brandId);
    for (const image of images) form.append("images", image);
    if (confirmCredits != null) form.set("confirmCredits", String(confirmCredits));
    return form;
  }
  form.set("headline", headline);
  form.set("price", price);
  form.set("url", url);
  form.set("brandColor", brandColor);
  if (brandId) form.set("brandId", brandId);
  for (const image of images) form.append("images", image);
  if (logo) form.set("logo", logo);
  if (confirmCredits != null) {
    form.set("confirmCredits", String(confirmCredits));
    if (audio) form.set("audio", audio);
    if (video) {
      form.set("video", video);
      form.set("videoStart", String(videoStart || 0));
    }
  }
  return form;
}

// The B-roll clips playing during a scene: what an overlay added to that scene would replace.
export function brollInScene(tracks, sceneId) {
  const clips = (key) => tracks?.find((t) => t.key === key)?.clips || [];
  const video = clips("video").find((c) => c.sceneId === sceneId);
  if (!video) return [];
  const end = (c) => c.startTime + (c.trimEnd - c.trimStart);
  return clips("broll").filter((c) => c.startTime < end(video) && end(c) > video.startTime);
}

async function answer(res) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Something went wrong. Please try again.");
  return body;
}

// The price and limits, or null when this account has no templates.
export async function templatesAvailable({ fetchFn, getHeaders } = defaults) {
  try {
    const res = await fetchFn(`${BASE}/config`, { headers: await getHeaders() });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

export async function draftText(description, { fetchFn, getHeaders } = defaults) {
  return answer(await fetchFn(`${BASE}/draft`, { method: "POST", headers: { ...(await getHeaders()), "Content-Type": "application/json" }, body: JSON.stringify({ description }) }));
}

export async function previewImage(fields, { fetchFn, getHeaders } = defaults) {
  const res = await fetchFn(`${BASE}/preview`, { method: "POST", headers: await getHeaders(), body: buildForm(fields) });
  if (!res.ok) await answer(res);
  return URL.createObjectURL(await res.blob());
}

export async function startRender(fields, confirmCredits, { fetchFn, getHeaders } = defaults) {
  return answer(await fetchFn(`${BASE}/render`, { method: "POST", headers: await getHeaders(), body: buildForm(fields, { confirmCredits }) }));
}

export async function waitForRender(jobId, { fetchFn = defaults.fetchFn, getHeaders = defaults.getHeaders, wait = (ms) => new Promise((r) => setTimeout(r, ms)), onStatus = () => {} } = {}) {
  for (;;) {
    const job = await answer(await fetchFn(`${BASE}/jobs/${encodeURIComponent(jobId)}`, { headers: await getHeaders() }));
    if (job.status === "done") return job;
    if (job.status === "failed") throw new Error(job.error);
    onStatus(job.status);
    await wait(3000);
  }
}

// ---- Choosing from the library: the same file types and size limits as an upload ----
const MB = 1024 * 1024;
const KINDS = {
  image: { types: { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" }, limit: 10 * MB },
  logo: { types: { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" }, limit: 10 * MB },
  video: { types: { mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm" }, limit: 100 * MB },
  music: { types: { mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", ogg: "audio/ogg", flac: "audio/flac" }, limit: 10 * MB },
};
const extension = (url) => /\.([a-z0-9]{2,5})$/i.exec(String(url).split(/[?#]/)[0])?.[1].toLowerCase() || "";

export function pickable(item, kind) {
  const ext = extension(item.url);
  if (kind === "music" && !ext) return true;   // saved songs can sit behind an address with no extension
  return !!KINDS[kind].types[ext];
}

export async function fileFromLibrary(item, kind, { fetchFn, getHeaders } = defaults) {
  const name = item.name || "Library file";
  const failed = () => new Error(`${name} could not be loaded from your library.`);
  let blob;
  try {
    // Only our own server gets the login; files on the storage address are public links.
    const res = item.url.startsWith("/") ? await fetchFn(item.url, { headers: await getHeaders() }) : await fetchFn(item.url);
    if (!res.ok) throw failed();
    blob = await res.blob();
  } catch { throw failed(); }
  const { types, limit } = KINDS[kind];
  if (blob.size > limit) throw new Error(`${name} is over ${limit / MB} MB, which is too big here.`);
  const ext = extension(item.url);
  const type = types[ext] || blob.type;
  const filename = ext && !name.toLowerCase().endsWith(`.${ext}`) ? `${name}.${ext}` : name;
  return new File([blob], filename, { type });
}

// Adding a template clip names a reel that has no name yet after its headline. Any other name stays.
export function reelNameFrom(current, headline) {
  const name = String(headline ?? "").replace(/\s+/g, " ").trim();
  return current === "Untitled Reel" && name ? name : current;
}
