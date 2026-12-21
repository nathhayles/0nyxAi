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
const SETTINGS = ["volume", "volumePoints", "fadeIn", "fadeOut", "muted", "splitFrom"]; // splitFrom: set when the clip was split (utils/clipTiming.js splitClip)

// A SPLIT voiceover is several saved clips of one scene and one audio file, each with its own part of the file. The
// rebuilt track has one clip per scene, so the extra pieces are re-created from it. It is a split when the saved pieces of
// one scene+file have DIFFERENT trimStart values; pieces that share a trimStart are duplicates (the old duplicate-clip
// bug) and only the first of them is kept. Overlaps are allowed (a half's edge can be dragged back out after the split).
// The left half of a real split looks untrimmed (splitClip gives it duration = its own length), so for split pieces the
// saved trimStart/trimEnd are ALWAYS applied. Pieces come back in source order; extra pieces get the id `<rebuilt id>_p<n>`.
const trimmedOf = (m) => {
  const ts = Number(m.trimStart) || 0, te = Number(m.trimEnd), sd = Number(m.duration);
  return ts > 0.001 || (Number.isFinite(te) && Number.isFinite(sd) && te < sd - 0.001);
};
// the distinct pieces (first of any that share a trimStart), in source order
function distinctPieces(pieces) {
  const out = [];
  for (const m of pieces) {
    const ts = Number(m.trimStart) || 0;
    if (!out.some((o) => Math.abs((Number(o.trimStart) || 0) - ts) <= 0.001)) out.push(m);
  }
  return out.sort((a, b) => (Number(a.trimStart) || 0) - (Number(b.trimStart) || 0));
}

export function mergeVoiceoverSettings(rebuiltTrack, savedTrack, savedVideoTrack) {
  const saved = Array.isArray(savedTrack?.clips) ? savedTrack.clips.filter((c) => c && c.sceneId != null && c.src) : [];
  if (!rebuiltTrack || !Array.isArray(rebuiltTrack.clips) || saved.length === 0) return rebuiltTrack;
  const keyOf = (c) => `${String(c.sceneId)}|${c.src}`;
  const pool = new Map(); // `${sceneId}|${src}` -> saved clips, in order
  for (const c of saved) {
    const k = keyOf(c);
    if (!pool.has(k)) pool.set(k, []);
    pool.get(k).push(c);
  }
  const rebuiltCount = new Map();
  for (const c of rebuiltTrack.clips) if (c?.sceneId != null) rebuiltCount.set(keyOf(c), (rebuiltCount.get(keyOf(c)) || 0) + 1);
  const splits = new Map(); // key -> the distinct pieces, in source order, for scenes that really were split
  for (const [k, pieces] of pool) {
    const n = rebuiltCount.get(k) || 0;
    const distinct = distinctPieces(pieces);
    if (n > 0 && distinct.length > 1 && distinct.length > n && distinct.every((m) => Number.isFinite(Number(m.trimEnd)))) splits.set(k, distinct);
  }
  const videoStart = new Map(
    (Array.isArray(savedVideoTrack?.clips) ? savedVideoTrack.clips : [])
      .filter((v) => v && v.sceneId != null && Number.isFinite(Number(v.startTime)))
      .map((v) => [String(v.sceneId), Number(v.startTime)]),
  );

  // c = a rebuilt clip, match = the saved piece that goes onto it. -> the clip, or null if the piece has nothing left of the file
  const apply = (c, match, id, always = false) => {
    const next = { ...c, ...(id ? { id } : {}) };
    for (const k of SETTINGS) if (k in match) next[k] = match[k];

    const ts = Number(match.trimStart) || 0, te = Number(match.trimEnd);
    if ((always || trimmedOf(match)) && Number.isFinite(te)) {
      const dur = Number(c.duration);
      if (Number.isFinite(dur) && dur > 0 && ts >= dur - 0.01) return null; // starts at or past the end of the file
      const end = Number.isFinite(dur) && dur > 0 ? Math.min(te, dur) : te;
      const start = Math.min(Math.max(0, ts), Math.max(0, end - 0.01));
      if (!(end > start)) return null;
      next.trimStart = start; next.trimEnd = end;
    }

    const sceneStart = videoStart.get(String(c.sceneId));
    if (sceneStart !== undefined && Number.isFinite(Number(match.startTime))) {
      const offset = Number(match.startTime) - sceneStart;
      if (Math.abs(offset - VOICEOVER_OFFSET) > 0.01) next.placedOffset = Math.round(offset * 1000) / 1000;
    }
    return next;
  };

  const seen = new Map(); // key -> how many rebuilt clips of it have been handled
  const clips = rebuiltTrack.clips.flatMap((c) => {
    if (c?.sceneId == null) return [c];
    const k = keyOf(c);
    const split = splits.get(k);
    if (split) {
      const j = seen.get(k) || 0; seen.set(k, j + 1);
      const last = j === rebuiltCount.get(k) - 1;
      const mine = last ? split.slice(j) : split.slice(j, j + 1);
      const out = mine.map((m, i) => apply(c, m, i === 0 ? undefined : `${c.id}_p${i}`, true)).filter(Boolean);
      return out.length ? out : [c];
    }
    const match = pool.get(k)?.shift();
    // a clip marked at split time has a REAL trim even when it looks untrimmed (a lone left half): always apply it
    return [match ? (apply(c, match, undefined, match.splitFrom != null) || c) : c];
  });
  return { ...rebuiltTrack, clips };
}
