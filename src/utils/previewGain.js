// The level (0-1) the editor preview plays one audio clip at. Pure, unit-tested (test/voiceClipVolume.test.js).
//
// Voice track: global Voice slider x the track's volume x THE CLIP'S OWN volume (0-100%, the clip inspector's slider) x the clip's volume
// envelope; silent when the track or the clip is muted. The export plays the voice at the same product (the clip's volume rides on each
// voiceoverPieces entry), only louder: it has 2.5x headroom, which a browser's audio element (max 1) cannot play, so the preview is
// relative to full instead of clamping the headroom away (it used to hide every slider value between 40 and 100%).
//
// Music, SFX and stems: exactly as before (slider x track x ceiling x envelope, clamped).
export function previewGain({ key, sliderVol = 1, trackVol = 100, trackMuted = false, envelopeV = 100, ceiling = 1, clip }) {
  const clamp01 = (n) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));
  if (trackMuted) return 0;
  if (key === "voiceover") {
    if (clip?.muted) return 0;
    const cv = Number(clip?.volume ?? 100);
    return clamp01(sliderVol * (trackVol / 100) * ((Number.isFinite(cv) ? cv : 100) / 100) * (envelopeV / 100));
  }
  return clamp01(sliderVol * (trackVol / 100) * ceiling * (envelopeV / 100));
}
