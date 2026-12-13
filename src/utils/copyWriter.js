// Helpers for the "3 hooks" picker and the caption writer (backend: POST /api/copy/hooks, /api/copy/caption).
// Pure where it can be, so it is unit-tested (test/copyWriter.test.js).
import { creditErrorMessage } from "./creditErrors.js";

// ── the opening line of a script ─────────────────────────────────────────────
// The first sentence of the first line (all of that line if it has no sentence end). Replacing less is
// the safe side: a hook never swallows the sentences after it. The label of a speaker ("@Maya: ") belongs
// to the opening. A full stop inside a number (3.5) does not end a sentence.
export function splitOpening(script) {
  const text = String(script ?? "");
  const lead = text.length - text.trimStart().length;
  const body = text.slice(lead);
  if (!body.trim()) return { start: 0, end: 0, opening: "" };
  const nl = body.indexOf("\n");
  const line = nl >= 0 ? body.slice(0, nl) : body;
  const m = /[.!?…。！？]+(?=\s|$)/.exec(line);
  const end = m ? m.index + m[0].length : line.length;
  const opening = line.slice(0, end).trimEnd();
  return { start: lead, end: lead + opening.length, opening };
}

// Replaces only the opening; everything after it stays exactly as it was.
export function applyOpening(script, newOpening) {
  const text = String(script ?? "");
  const { start, end, opening } = splitOpening(text);
  if (!opening) return text;
  return text.slice(0, start) + String(newOpening) + text.slice(end);
}

// ── request bodies ───────────────────────────────────────────────────────────
const narrationOf = (s) => String(s?.narration ?? "").trim();

// The rest of the reel's narration (every scene but `index`), for the writer's context.
export function sceneContext(scenes, index) {
  return (scenes || []).filter((_, i) => i !== index).map(narrationOf).filter(Boolean).join(" ");
}

// The Publish list (GET /api/reels/for-publish) sends each reel's narration as one string; a reel opened
// elsewhere may carry its scenes instead.
export function projectContext(project) {
  if (typeof project?.narration === "string" && project.narration.trim()) return project.narration.trim();
  return (project?.scenes || []).map(narrationOf).filter(Boolean).join(" ");
}

// Hooks for scene `index`: only its OPENING SENTENCE is rewritten. The rest of that scene and the other
// scenes' narration go along as context, so the hook fits what follows.
export function narrationOpeningRequest(scenes, index, platform = "general") {
  const narration = String(scenes?.[index]?.narration ?? "");
  const { end, opening } = splitOpening(narration);
  const rest = narration.slice(end).trim();
  const others = sceneContext(scenes, index);
  return hooksBody({ script: opening, mode: "opening", platform, context: [rest, others].filter(Boolean).join(" ") });
}

// A picked hook replaces the opening sentence; everything after it is untouched.
export const applyNarrationHook = (narration, text) => applyOpening(narration, text);

// The platforms the server writes captions for (routes/copy.js). Anything else is refused there.
export const COPY_PLATFORMS = Object.freeze(["instagram", "tiktok", "linkedin", "youtube"]);
export const isCopyPlatform = (p) => COPY_PLATFORMS.includes(p);

// Latest request wins: a reply is used only while its request is still the current one. reset() makes
// everything in flight stale (the reel or platform changed, or the dialog closed).
export function createRequestGate() {
  let current = 0;
  return { next: () => ++current, isCurrent: (token) => token === current, reset: () => { current += 1; } };
}

export function hooksBody({ script, mode, platform = "general", context = "" }) {
  return { script, mode, platform, context };
}

export function captionBody({ platform, project }) {
  const title = String(project?.title ?? "").trim();
  const untitled = title === "Untitled Reel" || title === "Untitled Project";
  return { platform, title: untitled ? "" : title, context: projectContext(project) };
}

export const hashtagsToText = (tags) => (tags || []).join(" ");
export const hashtagsFromText = (text) => String(text ?? "").split(/\s+/).filter(Boolean);

// ── server call ──────────────────────────────────────────────────────────────
// -> { ok: true, data } | { ok: false, error }  (error is a sentence fit to show the user)
export async function requestCopy(path, body, { fetchFn = fetch, getHeaders } = {}) {
  try {
    const headers = { "Content-Type": "application/json", ...(getHeaders ? await getHeaders() : {}) };
    const res = await fetchFn(`/api/copy/${path}`, { method: "POST", headers, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: creditErrorMessage(res.status, data) || data?.error || "Something went wrong. Please try again." };
    return { ok: true, data };
  } catch {
    return { ok: false, error: "Connection problem. Please check your connection and try again." };
  }
}

// What a call costs, for the buttons. Falls back to 1 (the price today) if the server cannot say.
export async function fetchCopyCost({ fetchFn = fetch, getHeaders } = {}) {
  try {
    const res = await fetchFn("/api/copy/cost", { headers: getHeaders ? await getHeaders() : {} });
    const data = await res.json();
    return { hooks: Number(data?.hooks) || 1, caption: Number(data?.caption) || 1 };
  } catch {
    return { hooks: 1, caption: 1 };
  }
}
