// Keeps the main video track end to end: no blank gaps, no overlaps, starting
// at 0, in the order the blocks currently sit. Pure (tracks in, tracks out).
//
// A scene's voiceover and avatar clips move with their scene: each is shifted
// by the move of the scene's FIRST video block, so a voice keeps its offset
// into the scene. Music, SFX and overlays are untouched (they sit on absolute
// times the user chose). `prevTracks` is the state before the action.
// Returns the SAME tracks array when no video block moves.
const round3 = (n) => Math.round(n * 1000) / 1000;
const span = (c) => {
  const s = (Number(c.trimEnd) || 0) - (Number(c.trimStart) || 0);
  return s > 0 ? s : Number(c.duration) || 0;
};
const FOLLOWERS = new Set(["voiceover", "avatar"]);

export function packVideoTrack(tracks, prevTracks = null) {
  const video = (tracks || []).find((t) => t?.key === "video");
  if (!video || !video.clips?.length) return tracks;

  // Where each block was BEFORE the action (a dragged block is already at its
  // drop position in `tracks`): its scene's voice moves by the move from there.
  const prevVideo = (prevTracks || []).find((t) => t?.key === "video");
  const prevStart = new Map((prevVideo?.clips || []).map((c) => [c.id, Number(c.startTime) || 0]));

  const order = video.clips.map((c, i) => ({ c, i })).sort((a, b) => (a.c.startTime - b.c.startTime) || (a.i - b.i));
  const newStart = new Map();
  const sceneDelta = new Map(); // sceneId -> shift of that scene's first block
  let cursor = 0;
  for (const { c } of order) {
    const start = round3(cursor);
    newStart.set(c.id, start);
    const delta = round3(start - (prevStart.has(c.id) ? prevStart.get(c.id) : Number(c.startTime) || 0));
    if (c.sceneId != null && !sceneDelta.has(String(c.sceneId))) sceneDelta.set(String(c.sceneId), delta);
    cursor = start + span(c);
  }
  const moved = video.clips.some((c) => Math.abs(newStart.get(c.id) - (Number(c.startTime) || 0)) > 1e-6);
  if (!moved) return tracks;

  return tracks.map((t) => {
    if (t === video) return { ...t, clips: t.clips.map((c) => ({ ...c, startTime: newStart.get(c.id) })) };
    if (!FOLLOWERS.has(t?.key)) return t;
    return {
      ...t,
      clips: (t.clips || []).map((c) => {
        const d = c?.sceneId != null ? sceneDelta.get(String(c.sceneId)) : 0;
        return d ? { ...c, startTime: Math.max(0, round3(c.startTime + d)) } : c;
      }),
    };
  });
}

// Does this action touch a video block (before or after)? Only then is the
// video track repacked, so moving a voice or SFX clip never disturbs a gap the
// user left on purpose.
const CLIP_ACTIONS = new Set(["DELETE_CLIP", "TRIM_CLIP", "SPEED_CLIP", "MOVE_CLIP"]);
export function actionTouchesVideo(prevState, nextState, action) {
  if (!CLIP_ACTIONS.has(action?.type)) return false;
  const has = (st) => !!st?.tracks?.find((t) => t.key === "video")?.clips?.some((c) => c.id === action.clipId);
  return has(prevState) || has(nextState);
}

// A reel saved before the save-side layout matched the editor can come back with the video track NOT end to end (a trim, split
// or speed change was saved with the following clips still at their old start times). When such a reel is opened, lay the
// track end to end ONCE, so what the editor shows is exactly what the next save stores. Voice and avatar clips follow their
// scene; music, SFX, text and B-roll are not touched.
//
// Never when a voice would be left running past its own scene, past the end of the video, or overlapping the next voice: then
// the reel is left exactly as saved. Returns the SAME tracks array when nothing moves or when closing is not safe.
const TOL = 0.05;
const playedSpan = (c) => { const s = (Number(c?.trimEnd) || 0) - (Number(c?.trimStart) || 0); return s > 0 ? s : Number(c?.duration) || 0; };
export function voiceTrouble(tracks) {
  const blocks = (tracks || []).find((t) => t?.key === "video")?.clips || [];
  const voices = ((tracks || []).find((t) => t?.key === "voiceover")?.clips || []).slice().sort((a, b) => (a.startTime || 0) - (b.startTime || 0));
  const blockEnd = new Map(); let videoEnd = 0;
  for (const b of blocks) { const e = (Number(b.startTime) || 0) + playedSpan(b); videoEnd = Math.max(videoEnd, e); if (b.sceneId != null) blockEnd.set(String(b.sceneId), Math.max(blockEnd.get(String(b.sceneId)) ?? 0, e)); }
  let n = 0;
  voices.forEach((v, i) => {
    const end = (Number(v.startTime) || 0) + playedSpan(v);
    if (v.sceneId != null && blockEnd.has(String(v.sceneId)) && end > blockEnd.get(String(v.sceneId)) + TOL) n++; // runs past its own scene
    if (blocks.length && end > videoEnd + TOL) n++;                                                             // runs past the end of the video
    if (i > 0 && (Number(v.startTime) || 0) < (Number(voices[i - 1].startTime) || 0) + playedSpan(voices[i - 1]) - TOL) n++; // overlaps the voice before it
  });
  return n;
}
export function packOnLoad(tracks) {
  const packed = packVideoTrack(tracks, tracks);
  if (packed === tracks) return tracks;
  return voiceTrouble(packed) > 0 ? tracks : packed;
}
