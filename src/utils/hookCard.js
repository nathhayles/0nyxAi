// A hook title card goes on the START of a reel, so everything already on the timeline moves later by its length, and
// moves back when that card is deleted. Pure (tracks in, tracks out); used by reducers/timelineReducer.js.
import { trimVolumePointsStart } from "./clipTiming.js";

const AT_START = 0.05; // seconds: clip times are sums of floats
const round3 = (n) => Math.round(n * 1000) / 1000;
const isSong = (key) => key === "music" || String(key).startsWith("stem-");
const startOf = (c) => Number(c?.startTime) || 0;
const span = (c) => (Number(c.trimEnd) || 0) - (Number(c.trimStart) || 0);
const videoClips = (tracks) => (tracks || []).find((t) => t.key === "video")?.clips || [];

// `by` seconds later (negative = earlier). A song that starts with the video keeps starting with it, under the card,
// and ends on the same picture as before: it gets longer (or shorter) instead, and its volume curve moves instead.
function shift(clip, key, by) {
  if (isSong(key) && startOf(clip) <= AT_START) {
    const trimEnd = round3(Math.max((Number(clip.trimStart) || 0) + 0.1, clip.trimEnd + by));
    return {
      ...clip, trimEnd, duration: round3(trimEnd - (Number(clip.trimStart) || 0)), sourceDuration: Math.max(clip.sourceDuration || 0, trimEnd),
      ...(clip.volumePoints?.length ? { volumePoints: trimVolumePointsStart(clip.volumePoints, -by) } : {}),
    };
  }
  return { ...clip, startTime: Math.max(0, round3(startOf(clip) + by)) };
}

export function insertHookCard(tracks, card) {
  const by = round3(span(card));
  return tracks.map((t) => {
    const moved = t.clips.map((c) => shift(c, t.key, by));
    return { ...t, clips: t.key === "video" ? [{ ...card, startTime: 0 }, ...moved] : moved };
  });
}

export function removeHookCard(tracks, clipId) {
  const by = -round3(span(videoClips(tracks).find((c) => c.id === clipId)));
  return tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => c.id !== clipId).map((c) => shift(c, t.key, by)) }));
}

// The hook card opening the reel, or null. A card that was dragged elsewhere is an ordinary scene.
export function hookCardAtStart(tracks) {
  return videoClips(tracks).find((c) => c.hookCard && startOf(c) <= AT_START) || null;
}

// The scene id of the card when this action deletes the card opening the reel, else null. One half of a split card,
// or a card that is the only thing on the reel, is deleted like any clip.
export function hookCardDeletedBy(action, tracks) {
  if (action?.type !== "DELETE_CLIP") return null;
  const card = hookCardAtStart(tracks), video = videoClips(tracks);
  if (!card || card.id !== action.clipId || video.length < 2) return null;
  return video.some((c) => c.id !== card.id && c.sceneId === card.sceneId) ? null : card.sceneId;
}
