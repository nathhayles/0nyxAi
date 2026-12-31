// "Redo this scene" for a stick man scene: a new voice and matching words for its edited narration. The server draws the
// clip (/api/motion-templates/story/redo); this decides when to offer it, what to warn about, and how the reel takes it.
import { getAuthHeaders } from "./auth.js";
import { isStickScene } from "./stickReplace.js";
import { removedVoiceFields } from "./serverVoicing.js";
import { packVideoTrack } from "./videoPack.js";

const BASE = "/api/motion-templates/story/redo";
const defaults = { fetchFn: (...a) => fetch(...a), getHeaders: getAuthHeaders };
const trimmed = (s) => String(s ?? "").trim();
const urlOf = (s) => s?.mediaUrl || s?.url || "";

export function canRedo(scene) {
  if (!scene || scene.storyRecipe?.toon || !(isStickScene(scene) || scene.storyRecipe) || !trimmed(scene.narration)) return false;   // a cartoon line is redone its own way
  // with a recipe we know what the clip says; without one, only that the narration was typed since
  const said = scene.storyRecipe?.beat?.say;
  return said !== undefined ? trimmed(scene.narration) !== trimmed(said) : !!scene.voiceoverStale;
}

// A clip made before scenes carried the mark still speaks its line: mark it when its narration is typed, or the save
// that follows would add a second voice.
export const markEditedStickClip = (scene) => (isStickScene(scene) && !scene.voiceInVideoUrl ? { ...scene, voiceInVideoUrl: urlOf(scene) } : scene);

const videoClips = (tracks, id) => (tracks?.find((t) => t.key === "video")?.clips || []).filter((c) => c.sceneId === id).sort((a, b) => a.startTime - b.startTime);
const hasVoiceover = (scene, tracks) => !!scene.voiceoverUrl || !!tracks?.find((t) => t.key === "voiceover")?.clips?.some((c) => c.sceneId === scene.id);

export function redoWarnings(scene, tracks) {
  const clips = videoClips(tracks, scene.id), out = [];
  if (hasVoiceover(scene, tracks)) out.push("This scene's separate voiceover will be removed. The new clip speaks the line itself.");
  const edited = clips.length > 1 || clips.some((c) => (c.speed ?? 1) !== 1 || (c.trimStart || 0) > 0.05 || (c.sourceDuration > 0 && c.trimEnd < c.sourceDuration - 0.1));
  if (edited) out.push("Your trim, split or speed change on this clip will be reset.");
  return out;
}

const length = (c) => Math.max(0, (Number(c.trimEnd) || 0) - (Number(c.trimStart) || 0)) || Number(c.duration) || 0;

// -> { scenes, tracks } with the new clip in, or null if the scene is gone or now shows something else.
// `said` is the line that was sent; `clipWas` the clip the redo started from.
export function applyRedo(scenes, tracks, sceneId, result, said, clipWas = null) {
  const scene = scenes.find((s) => s.id === sceneId);
  if (!scene || (clipWas && urlOf(scene) !== clipWas)) return null;
  const voiced = hasVoiceover(scene, tracks);
  const thumbnail = result.thumbnailUrl || result.url;
  const next = {
    ...scene,
    url: result.url, mediaUrl: result.url, mediaType: "video", thumbnail, stockThumb: thumbnail,
    duration: result.seconds, trimStart: 0, trimEnd: result.seconds, sourceDuration: result.seconds,
    name: result.title || scene.name, label: result.title || scene.label,
    narration: trimmed(scene.narration) === trimmed(said) ? result.say : scene.narration,
    voiceInVideoUrl: result.url, ...(result.recipe ? { storyRecipe: result.recipe } : {}),
    voiceoverStale: false, lipSynced: false, draftMediaUrl: null, upscaledMediaUrl: null,
    // marked as removed, or the server would give the scene its old voiceover back on the next save
    ...(voiced ? { ...removedVoiceFields(), word_timestamps: null, voiceoverSegments: null } : {}),
    ...(scene.autoMutedForVoiceover ? { sourceAudioMuted: false, autoMutedForVoiceover: false } : {}),
  };

  const clips = videoClips(tracks, sceneId), [first] = clips;
  const end = clips.reduce((t, c) => Math.max(t, c.startTime + length(c)), 0);
  const delta = first ? result.seconds - clips.reduce((t, c) => t + length(c), 0) : 0;
  const swapped = tracks.map((t) => ({
    ...t,
    clips: t.clips.flatMap((c) => {
      if (first && c.id === first.id) return [{ ...c, src: result.url, thumbnail, duration: result.seconds, trimStart: 0, trimEnd: result.seconds, sourceDuration: result.seconds, speed: 1, volumePoints: null, narration: next.narration, ...(c.label === scene.label ? { label: next.label } : {}) }];
      if (c.sceneId === sceneId && (t.key === "video" || t.key === "voiceover")) return [];
      // what sits on later scenes moves with them
      return [first && c.startTime >= end - 0.05 ? { ...c, startTime: Math.max(0, Math.round((c.startTime + delta) * 1000) / 1000) } : c];
    }),
  }));
  // close any gap left, as after a trim or delete (followers already moved with `delta`, so pack from here)
  return { scenes: scenes.map((s) => (s.id === sceneId ? next : s)), tracks: packVideoTrack(swapped, swapped) };
}

export const wasSaved = (lastBody, scene) => {
  try { return JSON.parse(lastBody).scenes.some((s) => s.id === scene.id && s.narration === scene.narration); } catch { return false; }
};

export function redoPriceText(info, drawing) {
  const credits = info.free ? 0 : info.prices[drawing];
  return { credits, button: info.free ? "Redo (free)" : `Redo for ${credits} credit${credits === 1 ? "" : "s"}` };
}

async function post(path, body, { fetchFn, getHeaders }) {
  const res = await fetchFn(`${BASE}${path}`, { method: "POST", headers: { ...(await getHeaders()), "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}
export const redoInfo = ({ reelId, sceneId }, io = defaults) => post("/options", { reelId, sceneId }, io);
export const startRedo = (request, io = defaults) => post("", request, io);
