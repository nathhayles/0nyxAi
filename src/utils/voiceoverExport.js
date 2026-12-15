// What the export plays for each video clip's voiceover, so it matches the editor: pure, unit-tested
// (test/voiceoverExportPieces.test.js). The export used to take the FIRST voiceover clip of the scene and play the whole
// audio file from the start of the scene, ignoring where the voice was moved, how it was trimmed, and that a split video
// clip's halves both got the same voice from its start.
//
// voiceoverPieces = [{ trimStart, trimEnd, offset, volume?, volumePoints?, fadeIn?, fadeOut? }]  (backend: lib/voicePieces.js)
//   trimStart / trimEnd : seconds into the audio file
//   offset              : seconds from the START OF THIS VIDEO CLIP where that part plays
//   volume              : only when the clip's own volume is not 100% (or it is muted: 0): the scene's voice volume x the clip's, in % (0 = silent)
// Each video clip gets only the part of each voice clip that falls inside it. The LAST video clip of a scene also keeps
// whatever runs past its end (the EXPORT extends the scene, holding the last frame), so nothing is cut off.
import { trimVolumePointsStart } from "./clipTiming.js";
import { clipFadeSeconds } from "./audioLevels.js";

const r3 = (n) => Math.round(n * 1000) / 1000;
const clipLength = (c) => (c.trimEnd || c.duration || 5) - (c.trimStart || 0);   // the same length the render request uses for a video clip
const voLength = (c) => (Number(c.trimEnd) || 0) - (Number(c.trimStart) || 0);
const sameScene = (a, b) => a != null && b != null && String(a) === String(b);

// Returns: undefined = send nothing (a lip-synced scene, an editor with no voice track, or a scene that never had a voice: the
// backend keeps today's behaviour); [] = this clip has NO voice (sceneHasVoice, but no voice clip falls inside it: the other half
// of a split, a voice trimmed short, a deleted voice clip), so it must send no voice at all; otherwise the pieces.
export function voicePiecesForVideoClip({ videoClip, videoClips = [], voClips, lipSynced = false, sceneHasVoice = false, baseVolume = 100 }) {
  if (lipSynced || !videoClip || !Array.isArray(voClips)) return undefined;   // a lip-synced scene's voice is baked into the video: trim/offset are ignored
  const cStart = Number(videoClip.startTime) || 0;
  const cEnd = cStart + clipLength(videoClip);
  const group = videoClips.filter((c) => videoClip.sceneId != null && sameScene(c.sceneId, videoClip.sceneId));
  const last = group.length ? group.reduce((a, b) => ((Number(b.startTime) || 0) >= (Number(a.startTime) || 0) ? b : a)) : videoClip;
  const windowEnd = last === videoClip || last.id === videoClip.id ? Infinity : cEnd;
  const mine = voClips.filter((c) => c && c.src !== undefined
    && (c.sceneId != null ? sameScene(c.sceneId, videoClip.sceneId) : Math.abs((Number(c.startTime) || 0) - cStart) < 0.1));
  if (!mine.length && !sceneHasVoice) return undefined;
  const pieces = [];
  for (const vo of mine) {
    const vs = Number(vo.startTime) || 0, ve = vs + voLength(vo);
    const a = Math.max(vs, cStart), b = Math.min(ve, windowEnd);
    if (!(b - a > 0.01)) continue;
    const piece = { trimStart: r3((Number(vo.trimStart) || 0) + (a - vs)), trimEnd: r3((Number(vo.trimStart) || 0) + (b - vs)), offset: r3(a - cStart) };
    // the clip's own volume slider / mute: absent when untouched, so an ordinary request is exactly what it always was
    const own = vo.muted ? 0 : Number(vo.volume ?? 100);
    if (Number.isFinite(own) && own !== 100) piece.volume = r3((Number(baseVolume ?? 100) || 0) * Math.max(0, own) / 100);
    // the clip's fade in / out (0.3 s) belongs to the piece that holds the clip's own start / end, not to a cut made by a video-clip split
    const fade = clipFadeSeconds(vo);
    if (fade.fadeIn && a - vs < 0.001) piece.fadeIn = fade.fadeIn;
    if (fade.fadeOut && ve - b < 0.001) piece.fadeOut = fade.fadeOut;
    if (Array.isArray(vo.volumePoints) && vo.volumePoints.length) piece.volumePoints = trimVolumePointsStart(vo.volumePoints, a - vs);
    pieces.push(piece);
  }
  if (!pieces.length) return [];
  return pieces.sort((x, y) => x.offset - y.offset);
}

// The karaoke highlight's clock: seconds into the voice's audio FILE at the playhead, or null when no voice is playing
// there. A scene with no voice clips keeps the old rule (time since its video clip started).
export function karaokeFileTime({ playhead, activeClip, voClips = [] }) {
  const mine = voClips.filter((c) => c && activeClip && (c.sceneId != null ? sameScene(c.sceneId, activeClip.sceneId) : false));
  if (!mine.length) return playhead - (activeClip?.startTime ?? 0);
  const vo = mine.find((c) => playhead >= c.startTime && playhead < c.startTime + voLength(c));
  return vo ? playhead - vo.startTime + (Number(vo.trimStart) || 0) : null;
}
