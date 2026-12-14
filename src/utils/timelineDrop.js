// What a media drop onto a timeline track does (Library / Visuals / SFX /
// Elements panels all drag the same "application/onyx-media" payload).
// Pure, so it's unit-tested (test/timelineDrop.test.js); SequencerPanel's
// TrackRow calls it on drop.
import { clipOverlapsTrack } from "../reducers/timelineReducer.js";

// Media "kind" each track accepts. The voice-over track takes audio too (a user's own recording), but only
// dropped over a scene: it becomes that scene's voice-over.
export const TRACK_ACCEPTS = {
  video:     ["video", "image"],
  broll:     ["video", "image"],
  fx:        ["video", "image", "fx"],
  voiceover: ["audio"],
  music:     ["audio"],
  sfx:       ["audio"],
};

export function mediaKind(media) {
  return media?.type || media?.mediaType || (media?.elementType ? "fx" : null) || "video";
}

// Dynamic stem tracks (key starts with "stem-") aren't in TRACK_ACCEPTS but
// are always audio.
export function isDropAllowed(trackKey, media) {
  const accepted = TRACK_ACCEPTS[trackKey] || (String(trackKey).startsWith("stem-") ? ["audio"] : null);
  if (!accepted) return true; // unknown custom track -- don't block
  return accepted.includes(mediaKind(media));
}

// The scene clip on the video track under time t, if any.
export function sceneClipAt(track, t) {
  return (track?.clips || []).find((c) => {
    if (!c?.sceneId) return false;
    const start = c.startTime || 0;
    const len = (c.trimEnd ?? c.duration ?? 0) - (c.trimStart ?? 0);
    return t >= start && t < start + len;
  }) || null;
}

// -> { action: "reject" }
//  | { action: "replace-scene", clip }   video/image dropped on a scene: swap the
//                                        scene's media (what Apply does, aimed
//                                        at the scene under the cursor)
//  | { action: "replace-music" }         audio on the music track: becomes the
//                                        reel's music (what Apply does; the
//                                        export only reads one music clip)
//  | { action: "set-voiceover", clip }   audio on the voice-over track, over a scene: the scene's own voice-over
//  | { action: "add", time }             a new clip at `time`
// `cursorTime` is where the pointer is; `time` is the (possibly snapped) clip
// start used for a new clip.
export function resolveTimelineDrop(track, media, { cursorTime, time, videoTrack }) {
  const key = track?.key;
  if (!key || !isDropAllowed(key, media)) return { action: "reject" };
  const kind = mediaKind(media);
  if (key === "voiceover") {
    // a recording belongs to a scene: the one under the cursor
    const clip = sceneClipAt(videoTrack, cursorTime);
    return clip ? { action: "set-voiceover", clip } : { action: "reject" };
  }
  if (key === "video" && (kind === "video" || kind === "image")) {
    const clip = sceneClipAt(track, cursorTime);
    if (clip) return { action: "replace-scene", clip };
  }
  if (key === "music" && kind === "audio") return { action: "replace-music" };
  const dur = Number(media?.duration) || 5;
  if (clipOverlapsTrack(track, time, dur)) return { action: "reject" };
  return { action: "add", time };
}
