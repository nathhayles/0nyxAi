// The global Voice slider's value, made safe. It is React state only (not saved on the reel), but a non-finite value (undefined/NaN)
// used to show "100%" on the slider (`?? 100`), a muted icon (`> 0`), and play at gain NaN -> 0. Every reader uses this instead, so
// the slider, its label, the speaker icon and the preview always agree: non-numbers are full level, a real 0 is a real mute.
export function normalizeVoiceVolume(value) {
  if (value === null || value === undefined || value === "") return 100;
  const n = Number(value);
  if (!Number.isFinite(n)) return 100;
  return Math.min(100, Math.max(0, n));
}

// The same value as a 0-1 level (what an <audio> element's volume and previewGain's sliderVol take).
export const voiceVolumeLevel01 = (value) => normalizeVoiceVolume(value) / 100;
