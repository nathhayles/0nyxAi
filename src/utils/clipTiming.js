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
import { trackLevel } from "./audioLevels.js";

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

// ── Volume envelopes ─────────────────────────────────────────────────────────
// A clip's volume points { t, v } have t in TIMELINE seconds measured from the clip's visible start (0 = the left
// edge as drawn), v 0-100. The editor draws them that way and the export applies them that way, so cutting a clip
// must re-cut its points, or the envelope slides against the picture.
const ENV_EPS = 1e-9;
const byTime = (a, b) => a.t - b.t;

// Level at local time t: flat before the first point and after the last, straight lines between.
export function evalVolumeEnvelope(points, t) {
  if (!points || points.length < 2) return points?.[0]?.v ?? 100;
  const pts = [...points].sort(byTime);
  if (t <= pts[0].t) return pts[0].v;
  if (t >= pts[pts.length - 1].t) return pts[pts.length - 1].v;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (t >= a.t && t <= b.t) {
      const frac = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
      return a.v + (b.v - a.v) * frac;
    }
  }
  return 100;
}

// Seconds since the clip starts on the timeline: what the envelope is read at. NOT the position in the source
// file (that adds trimStart); the preview used to add it, so a trimmed clip's envelope ran ahead of the editor's
// drawing and of the export.
export const envelopeLocalTime = (clip, playhead) => Math.max(0, playhead - (Number(clip?.startTime) || 0));

// Cut an envelope at local time T -> [left points, right points]. Each side gets a point on the cut at the level
// the envelope had there, so both halves sound exactly like the original over their part. The right half starts
// at its own 0. No points -> [null, null].
export function splitVolumePoints(points, T) {
  if (!Array.isArray(points) || points.length === 0) return [null, null];
  const pts = [...points].sort(byTime).map((p) => ({ t: p.t, v: p.v }));
  if (pts.length === 1) return [pts, pts.map((p) => ({ ...p }))]; // a single point is a flat level
  const vAt = evalVolumeEnvelope(pts, T);
  const left = pts.filter((p) => p.t < T - ENV_EPS);
  left.push({ t: T, v: vAt });
  const right = [{ t: 0, v: vAt }, ...pts.filter((p) => p.t > T + ENV_EPS).map((p) => ({ t: p.t - T, v: p.v }))];
  return [left, right];
}

// The envelope after the clip's START moved by d timeline seconds (d > 0 trims in, d < 0 reveals earlier footage).
// Trimmed in: it begins d seconds into the old envelope. Trimmed out: nothing was set there, so the first level
// holds and everything else shifts right. Points are in timeline seconds, like d (utils/clipTiming trimStartBy).
export function trimVolumePointsStart(points, d) {
  if (!Array.isArray(points) || points.length === 0 || !d) return points;
  const pts = [...points].sort(byTime).map((p) => ({ t: p.t, v: p.v }));
  if (d > 0) {
    const v0 = evalVolumeEnvelope(pts, d);
    return [{ t: 0, v: v0 }, ...pts.filter((p) => p.t > d + ENV_EPS).map((p) => ({ t: p.t - d, v: p.v }))];
  }
  const out = pts.map((p) => ({ t: p.t - d, v: p.v }));
  if (out[0].t > ENV_EPS) out.unshift({ t: 0, v: out[0].v });
  return out;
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
  // A split voiceover's pieces are marked (saved with the timeline like any clip field): the left half looks exactly
  // like an untrimmed clip (duration = its own length), so after the other half is deleted the reload could not tell
  // its trim was real (utils/timelineReload.js). The id of the first clip that was split names the group.
  if (clip.trackKey === "voiceover") {
    const group = clip.splitFrom ?? clip.id;
    left.splitFrom = group;
    right.splitFrom = group;
  }
  // each half gets the part of the volume envelope that belongs to it
  if (Array.isArray(clip.volumePoints) && clip.volumePoints.length) {
    const [lp, rp] = splitVolumePoints(clip.volumePoints, leftDur);
    left.volumePoints = lp;
    right.volumePoints = rp;
  }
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

// The level (0-1) a scene video's own sound plays at in the editor preview: the scene's source-audio volume times
// the clip's volume envelope at the playhead. The export applies the envelope (render.js videoToVideo ->
// volumeFilterChain); the preview set the scene volume only, so a dip drawn on a video clip changed the export but
// not what you heard. Mute is separate (el.muted). One helper, used wherever a scene video's volume is set.
export function sourceAudioVolumeAt(scene, clip, playhead, row = null) {
  const raw = Number(scene?.sourceAudioVolume);
  const base = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 100;
  let env = 100;
  if (clip?.volumePoints?.length) {
    const e = evalVolumeEnvelope(clip.volumePoints, envelopeLocalTime(clip, playhead));
    env = Number.isFinite(e) ? Math.min(100, Math.max(0, e)) : 100;
  }
  return (base / 100) * (env / 100) * (trackLevel(100, row) / 100);   // x the VIDEO row's own volume; 0 when muted
}

// What the panel dispatches for one mouse move of a left-trim drag, computed
// from the clip as it was when the drag began (so dragging in and back out
// loses nothing). A video block is only trimmed: the video track keeps blocks
// end to end (utils/videoPack.js), so the block stays put and later blocks
// pull up. A separate MOVE to "original start + shift" would be a drag past
// the next block and REORDER it, so none is sent. Clips on other tracks are
// not packed, so they still move with their head.
// startBounds ({lo, hi}, a voice's limits) stops the trim where the start would
// be clamped, so the cut and the move stay the same length.
export function trimStartActions(clip, dSec, gesture, startBounds = null) {
  let d = dSec;
  if (startBounds) {
    const at = Number(clip.startTime) || 0;
    d = Math.min(Math.max(0, startBounds.hi - at), Math.max(Math.min(0, startBounds.lo - at), d));
  }
  const { trimStart, trimEnd, shift } = trimStartBy(clip, d);
  const volumePoints = clip.volumePoints ? trimVolumePointsStart(clip.volumePoints, shift) : undefined;
  const actions = [{ type: "TRIM_CLIP", clipId: clip.id, trimStart, trimEnd, volumePoints, gesture }];
  if (clip.trackKey !== "video") {
    actions.push({ type: "MOVE_CLIP", clipId: clip.id, startTime: Math.max(0, (Number(clip.startTime) || 0) + shift), gesture });
  }
  return actions;
}
