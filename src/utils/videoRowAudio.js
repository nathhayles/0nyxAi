// The VIDEO timeline row's mute and volume act on the clips' own sound, on top of each scene's Clip Audio setting.
// One place for that sum, so the preview and every export agree.
import { trackLevel } from "./audioLevels.js";
import { sourceAudioVolumeAt } from "./clipTiming.js";

export const videoRow = (tracks) => (tracks || []).find((t) => t.key === "video");

// What an export sends for a scene (the server's render.js videoToVideo takes both).
export const sourceAudio = (scene, row) => ({
  sourceAudioVolume: trackLevel(scene?.sourceAudioVolume ?? 100, row),
  sourceAudioMuted: !!scene?.sourceAudioMuted || !!row?.muted,
});

// The same for the preview's video element.
export function applySourceAudio(el, scene, clip, playhead, row) {
  el.muted = !!scene?.sourceAudioMuted || !!row?.muted;
  el.volume = sourceAudioVolumeAt(scene, clip, playhead, row);
}

// A reload can rebuild the row's clips from the scenes; the user's mute and volume stay.
export const keepRowSettings = (rebuilt, saved) => ({ ...rebuilt, volume: saved?.volume ?? rebuilt?.volume, muted: saved?.muted ?? rebuilt?.muted });
