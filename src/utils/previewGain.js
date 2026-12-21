// The level (0-1) the editor preview plays one audio clip at. Pure, unit-tested (test/voiceClipVolume.test.js, test/audioLevels.test.js).
//
// Voice track: global Voice slider x the track's volume x THE CLIP'S OWN volume (0-100%, the clip inspector's slider) x the clip's volume
// envelope; silent when the track or the clip is muted. The export plays the voice at the same product (the clip's volume rides on each
// voiceoverPieces entry), only louder: it has 2.5x headroom, which a browser's audio element (max 1) cannot play, so the preview is
// relative to full instead of clamping the headroom away (it used to hide every slider value between 40 and 100%).
//
// SFX: the CLIP's own volume (the export reads it per clip; it falls back to the SFX slider) x track x the SFX ceiling x envelope.
// Music and stems: slider x track x ceiling x envelope, as before; a music clip's own volume is not read (the Music volume slider is
// the one level, and the export reads that).
//
// Every track: x the clip's fade (0.3 s ramps at its start and end) when `localTime` (seconds into the clip) is given.
import { fadeFactor } from "./audioLevels.js";

// A slider value that is not a finite number (undefined/NaN/null) is full level, never silence: a corrupt value must not mute the preview.
const finiteOr1 = (v) => (typeof v === "number" && Number.isFinite(v) ? v : (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : 1));

export function previewGain({ key, sliderVol = 1, trackVol = 100, trackMuted = false, envelopeV = 100, ceiling = 1, clip, localTime }) {
  const clamp01 = (n) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));
  sliderVol = finiteOr1(sliderVol);
  if (trackMuted) return 0;
  const fade = localTime === undefined ? 1 : fadeFactor(clip, localTime);
  if (key === "voiceover") {
    if (clip?.muted) return 0;
    const cv = Number(clip?.volume ?? 100);
    return clamp01(sliderVol * (trackVol / 100) * ((Number.isFinite(cv) ? cv : 100) / 100) * (envelopeV / 100) * fade);
  }
  if (key === "sfx") {
    const cv = Number(clip?.volume);
    const level = clip?.volume !== undefined && clip?.volume !== null && Number.isFinite(cv) ? cv / 100 : sliderVol;
    return clamp01(level * (trackVol / 100) * ceiling * (envelopeV / 100) * fade);
  }
  return clamp01(sliderVol * (trackVol / 100) * ceiling * (envelopeV / 100) * fade);
}

// Why previewGain() is 0 for these inputs: the first input that makes it so, as a sentence, or null when it is not 0.
// The editor logs it once per clip so a silent preview is diagnosable from the console.
export function explainSilentGain({ key, sliderVol = 1, trackVol = 100, trackMuted = false, envelopeV = 100, clip, localTime, ...rest }) {
  if (previewGain({ key, sliderVol, trackVol, trackMuted, envelopeV, clip, localTime, ...rest }) !== 0) return null;
  const num = (v) => Number(v);
  if (trackMuted) return "the track is muted";
  if (key === "voiceover" && clip?.muted) return "the clip is muted";
  if (finiteOr1(sliderVol) === 0) return `the ${key} slider is 0`;
  if (!Number.isFinite(num(trackVol))) return `the track volume is not a number (${String(trackVol)})`;
  if (num(trackVol) === 0) return "the track volume is 0";
  if (key === "voiceover" || key === "sfx") {
    const cv = clip?.volume;
    if (cv !== undefined && cv !== null && !Number.isFinite(Number(cv))) return `the clip volume is not a number (${String(cv)})`;
    if (cv !== undefined && cv !== null && Number(cv) === 0) return "the clip volume is 0";
  }
  if (!Number.isFinite(num(envelopeV))) return `the volume envelope is not a number (${String(envelopeV)})`;
  if (num(envelopeV) === 0) return "the volume envelope is 0";
  if (rest.ceiling === 0) return "the track ceiling is 0";
  return localTime === undefined ? "the gain resolves to 0" : "the clip fade is at 0 here";
}
