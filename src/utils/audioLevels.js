// Levels and fades shared by the preview's audio loop and the export request, so the two cannot drift. Pure, unit-tested
// (test/audioLevels.test.js).

export const FADE_SECONDS = 0.3;

// A level the export sends (a 0-100 percent), after the TRACK's own volume and mute: a muted track is 0, else the level x the track's
// volume / 100. No level (undefined) stays undefined so the server's own default still applies. Untouched tracks change nothing.
export function trackLevel(level, track) {
  if (level === undefined || level === null) return level;
  if (track?.muted) return 0;
  const tv = Number(track?.volume ?? 100);
  return Number.isFinite(tv) && tv !== 100 ? Math.round(level * Math.max(0, tv)) / 100 : level;
}

// The clip's fade toggles (the context menu's "Fade in / Fade out (0.3s)") as seconds for the export.
export function clipFadeSeconds(clip) {
  return { fadeIn: clip?.fadeIn ? FADE_SECONDS : 0, fadeOut: clip?.fadeOut ? FADE_SECONDS : 0 };
}

// The fade's gain (0-1) `localTime` seconds into the clip's visible span: a 0.3 s ramp up at the start and down at the end; the two are
// shortened together on a clip too short for both. A clip with no fade is 1 at every time.
export function fadeFactor(clip, localTime) {
  const { fadeIn, fadeOut } = clipFadeSeconds(clip);
  if (!fadeIn && !fadeOut) return 1;
  const len = (Number(clip?.trimEnd) || 0) - (Number(clip?.trimStart) || 0);
  let fi = fadeIn, fo = fadeOut;
  if (len > 0 && fi + fo > len) { const k = len / (fi + fo); fi *= k; fo *= k; }
  const t = Number(localTime) || 0;
  let g = 1;
  if (fi > 0) g = Math.min(g, Math.max(0, t / fi));
  if (fo > 0 && len > 0) g = Math.min(g, Math.max(0, (len - t) / fo));
  return Math.min(1, Math.max(0, g));
}
