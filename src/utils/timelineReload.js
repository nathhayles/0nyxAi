// Helpers for rebuilding the timeline when a saved reel is loaded. Pure, unit-tested (test/voiceoverReload.test.js).

// The voiceover track is rebuilt from the scenes on every load (so positions and lengths always follow the
// current narration, and a stale or duplicate clip can never come back). That used to throw away what the user
// had set on each voiceover clip. This puts the settings back: for each rebuilt clip, the saved clip of the SAME
// scene and the SAME audio file (so a regenerated narration starts fresh: old points would not fit its length)
// gives its volume, volume points, fades and mute. Position and length stay as rebuilt. Nothing is added or
// brought back from the saved track.
//
// Trim and placement come back too (they used to snap to the scene's defaults on every reload):
//  - TRIM: if the saved clip was trimmed (head or tail), its trimStart/trimEnd go onto the rebuilt clip, clamped to
//    the file's length. An untrimmed saved clip pins nothing, so a corrected scene length still wins.
//  - PLACEMENT: if the saved clip was moved off its default spot, its offset from the SAVED scene start goes on as
//    `placedOffset`; anchorVoiceoverClips (utils/sceneAutoFit.js) turns it into a start time from the scene's current
//    start and drops the marker. An offset (not a time) so moving or re-fitting the scene still carries the voiceover.
import { VOICEOVER_OFFSET } from "./sceneAutoFit.js";
const SETTINGS = ["volume", "volumePoints", "fadeIn", "fadeOut", "muted"];

export function mergeVoiceoverSettings(rebuiltTrack, savedTrack, savedVideoTrack) {
  const saved = Array.isArray(savedTrack?.clips) ? savedTrack.clips.filter((c) => c && c.sceneId != null && c.src) : [];
  if (!rebuiltTrack || !Array.isArray(rebuiltTrack.clips) || saved.length === 0) return rebuiltTrack;
  const pool = new Map(); // `${sceneId}|${src}` -> saved clips, in order
  for (const c of saved) {
    const k = `${String(c.sceneId)}|${c.src}`;
    if (!pool.has(k)) pool.set(k, []);
    pool.get(k).push(c);
  }
  const videoStart = new Map(
    (Array.isArray(savedVideoTrack?.clips) ? savedVideoTrack.clips : [])
      .filter((v) => v && v.sceneId != null && Number.isFinite(Number(v.startTime)))
      .map((v) => [String(v.sceneId), Number(v.startTime)]),
  );
  const clips = rebuiltTrack.clips.map((c) => {
    const match = c?.sceneId != null ? pool.get(`${String(c.sceneId)}|${c.src}`)?.shift() : undefined;
    if (!match) return c;
    const next = { ...c };
    for (const k of SETTINGS) if (k in match) next[k] = match[k];

    const ts = Number(match.trimStart) || 0, te = Number(match.trimEnd), sd = Number(match.duration);
    const trimmed = ts > 0.001 || (Number.isFinite(te) && Number.isFinite(sd) && te < sd - 0.001);
    if (trimmed && Number.isFinite(te)) {
      const dur = Number(c.duration);
      const end = Number.isFinite(dur) && dur > 0 ? Math.min(te, dur) : te;
      const start = Math.min(Math.max(0, ts), Math.max(0, end - 0.01));
      if (end > start) { next.trimStart = start; next.trimEnd = end; }
    }

    const sceneStart = videoStart.get(String(c.sceneId));
    if (sceneStart !== undefined && Number.isFinite(Number(match.startTime))) {
      const offset = Number(match.startTime) - sceneStart;
      if (Math.abs(offset - VOICEOVER_OFFSET) > 0.01) next.placedOffset = Math.round(offset * 1000) / 1000;
    }
    return next;
  });
  return { ...rebuiltTrack, clips };
}
