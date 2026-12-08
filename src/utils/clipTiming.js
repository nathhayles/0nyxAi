// Timing rules for a timeline clip, shared by the reducer, the trim handles
// and the export request. Pure, so it's unit-tested (test/clipTiming.test.js).
//
// A clip's fields, as the preview reads them (EditorV2's playback:
// currentTime = trimStart + (playhead - startTime) * speed):
//   trimStart       where the clip starts in the SOURCE file (source seconds)
//   trimEnd         trimStart + the clip's length ON THE TIMELINE
//   speed           1 = normal, 2 = twice as fast, 0.5 = half speed
//   sourceDuration  how much of the source the clip plays (source seconds),
//                   = (trimEnd - trimStart) * speed
//
// sourceDuration used to be set once and then copied unchanged by split and
// never updated by trimming, so the export (which sent
// trimEnd = trimStart + sourceDuration) played every split or end-trimmed
// clip to the end of its original span. Speed changes (SPEED_CLIP, speed
// ramps, slow-mo) read it too, so a split piece sped up later grew back to
// the whole original length.

const MIN_CLIP = 0.1;    // shortest clip a trim may leave (timeline seconds)
const MATCH_EPS = 0.01;  // sourceDuration within 10ms of the trims = untouched

function speedOf(clip) {
  const s = Number(clip?.speed);
  return Number.isFinite(s) && s > 0 ? s : 1;
}

// Seconds of source the clip's current trims play.
export function sourceSpan(clip) {
  return (clip.trimEnd - clip.trimStart) * speedOf(clip);
}

// Seconds of source the clip plays, for the export and for speed changes.
// The stored sourceDuration when it still matches the trims (every clip that
// was never split or trimmed, so those keep exactly the value they always
// had), else the trims. Reels saved before this fix keep a stale
// sourceDuration on split/trimmed clips, so it can't be trusted on its own.
export function sourceSeconds(clip) {
  const span = sourceSpan(clip);
  const sd = clip.sourceDuration;
  const useStored = sd != null && Number.isFinite(Number(sd)) && Math.abs(Number(sd) - span) < MATCH_EPS;
  return useStored ? sd : span;
}

// The source position the export should stop at.
export function exportTrimEnd(clip) {
  return clip.trimStart + sourceSeconds(clip) || null;
}

// Split at an absolute timeline time -> [left, right], or null when the cut
// would leave a piece of MIN_CLIP or less (same guard SPLIT_CLIP always had).
// Both halves keep the clip's speed; the right half starts in the source
// where the left half's playback ends.
export function splitClip(clip, atTime, rightId, minPiece = MIN_CLIP) {
  const length = clip.trimEnd - clip.trimStart;
  const leftDur = atTime - clip.startTime;
  if (leftDur <= minPiece || leftDur >= length - minPiece) return null;
  const rightDur = length - leftDur;
  const speed = speedOf(clip);
  const rightStart = clip.trimStart + leftDur * speed;
  const left = { ...clip, duration: leftDur, trimEnd: clip.trimStart + leftDur, sourceDuration: leftDur * speed };
  const right = {
    ...clip, id: rightId, startTime: atTime, duration: rightDur,
    trimStart: rightStart, trimEnd: rightStart + rightDur, sourceDuration: rightDur * speed,
  };
  return [left, right];
}

// Dragging the start handle by dx timeline seconds (positive = trim in).
// The source start moves by dx * speed and the clip shortens by dx on the
// timeline, so the frames left on screen don't shift. Never before the
// source start, never shorter than MIN_CLIP.
export function trimStartBy(clip, dx) {
  const speed = speedOf(clip);
  const length = clip.trimEnd - clip.trimStart;
  const maxIn = length - MIN_CLIP;
  const minIn = -clip.trimStart / speed;
  const d = Math.min(maxIn, Math.max(minIn, dx));
  const trimStart = clip.trimStart + d * speed;
  return { trimStart, trimEnd: trimStart + (length - d), shift: d };
}

// Dragging the end handle by dx timeline seconds (negative = trim in).
export function trimEndBy(clip, dx) {
  return { trimStart: clip.trimStart, trimEnd: Math.max(clip.trimStart + MIN_CLIP, clip.trimEnd + dx) };
}
