// Helpers for rebuilding the timeline when a saved reel is loaded. Pure, unit-tested (test/voiceoverReload.test.js).

// The voiceover track is rebuilt from the scenes on every load (so positions and lengths always follow the
// current narration, and a stale or duplicate clip can never come back). That used to throw away what the user
// had set on each voiceover clip. This puts the settings back: for each rebuilt clip, the saved clip of the SAME
// scene and the SAME audio file (so a regenerated narration starts fresh: old points would not fit its length)
// gives its volume, volume points, fades and mute. Position and length stay as rebuilt. Nothing is added or
// brought back from the saved track.
const SETTINGS = ["volume", "volumePoints", "fadeIn", "fadeOut", "muted"];

export function mergeVoiceoverSettings(rebuiltTrack, savedTrack) {
  const saved = Array.isArray(savedTrack?.clips) ? savedTrack.clips.filter((c) => c && c.sceneId != null && c.src) : [];
  if (!rebuiltTrack || !Array.isArray(rebuiltTrack.clips) || saved.length === 0) return rebuiltTrack;
  const pool = new Map(); // `${sceneId}|${src}` -> saved clips, in order
  for (const c of saved) {
    const k = `${String(c.sceneId)}|${c.src}`;
    if (!pool.has(k)) pool.set(k, []);
    pool.get(k).push(c);
  }
  const clips = rebuiltTrack.clips.map((c) => {
    const match = c?.sceneId != null ? pool.get(`${String(c.sceneId)}|${c.src}`)?.shift() : undefined;
    if (!match) return c;
    const next = { ...c };
    for (const k of SETTINGS) if (k in match) next[k] = match[k];
    return next;
  });
  return { ...rebuiltTrack, clips };
}
