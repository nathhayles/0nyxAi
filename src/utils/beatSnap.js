// "Snap cuts to beat": pure planning code, unit-tested (test/beatSnap.test.js). Nothing here touches the DOM,
// the network or the timeline: it turns (beats, the music clip, the scenes) into a PLAN the editor shows as a
// preview and applies in one step.
//
// What it does: every existing cut between two scenes moves to the nearest line of a beat grid (every 1, 2, 4
// or 8 beats). Scene count and order, and the total length, never change. Each scene keeps its in-point
// (trimStart); only its LENGTH follows the cuts. Moving a cut always makes one of its two scenes longer, so
// that scene needs spare footage: a video is never stretched past its source (an image can be), a scene is
// never made shorter than its voiceover needs, and a lip-synced or avatar scene does not change at all. A cut
// that cannot move without breaking one of those rules stays where it is and is reported with the reason.

export const BEAT_STEPS = [1, 2, 4, 8];
export const DEFAULT_STEP = 4;
export const MIN_SCENE_SECONDS = 0.5;

const EPS = 1e-6;
const ALIGNED = 0.01;          // a cut within 10 ms of a line counts as already on the beat
const GAP_TOLERANCE = 0.02;
const speedOf = (c) => (Number(c?.speed) > 0 ? Number(c.speed) : 1);
const lenOf = (c) => c.trimEnd - c.trimStart;
const round6 = (n) => Math.round(n * 1e6) / 1e6;

// The grid on the TIMELINE, in seconds. Beat times are seconds into the music file. The music clip plays the
// file from `trimStart` at timeline time `startTime` (the export honours both), so only beats inside
// [trimStart, trimEnd] exist, at startTime + (beat - trimStart). `everyN` keeps one beat in N, counted from
// `phase` (0..N-1: which beat counts as "1"); `nudge` (seconds) shifts every line.
export function gridTimes({ beats, music, everyN = DEFAULT_STEP, phase = 0, nudge = 0 }) {
  if (!Array.isArray(beats) || !music) return [];
  const trimStart = Number(music.trimStart) || 0;
  const trimEnd = Number(music.trimEnd);
  const startTime = Number(music.startTime) || 0;
  if (!Number.isFinite(trimEnd) || trimEnd <= trimStart) return [];
  const n = Math.max(1, Math.floor(Number(everyN)) || 1);
  const ph = (((Math.floor(Number(phase)) || 0) % n) + n) % n;
  const shift = Number(nudge) || 0;
  const out = [];
  beats.forEach((b, i) => {
    if (!Number.isFinite(b)) return;
    if ((((i - ph) % n) + n) % n !== 0) return;
    if (b < trimStart - 1e-9 || b > trimEnd + 1e-9) return;
    out.push(round6(startTime + (b - trimStart) + shift));
  });
  return out;
}

// clips: the video track's clips { id, startTime, trimStart, trimEnd, speed, kind: "video" | "image" }.
// sourceLengths: { clipId: seconds of the whole source file | null }.  voiceMin: { clipId: shortest the scene may
// be }.  locked: { clipId: "reason" } for scenes that must not change length.
// -> { cuts: [{ index, fromTime, toTime, delta, status: "snapped" | "aligned" | "flagged", reason, leftId, rightId }],
//      changes: [{ clipId, startTime, length }], summary: { snapped, aligned, flagged } }
export function planSnap({ clips, grid, sourceLengths = {}, voiceMin = {}, locked = {}, minLength = MIN_SCENE_SECONDS }) {
  const sorted = [...(clips || [])].sort((a, b) => a.startTime - b.startTime);
  const n = sorted.length;
  const G = (grid || []).filter(Number.isFinite).sort((a, b) => a - b);
  const interval = (() => {
    if (G.length < 2) return Infinity;
    const gaps = G.slice(1).map((t, i) => t - G[i]).sort((a, b) => a - b);
    return gaps[Math.floor(gaps.length / 2)];
  })();

  const start0 = sorted.map((c) => c.startTime);
  const len0 = sorted.map(lenOf);
  const startNew = [...start0];
  const endNew = sorted.map((c, i) => start0[i] + len0[i]);
  const cuts = [];

  const nearest = (t) => {
    if (!G.length) return null;
    let lo = 0, hi = G.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (G[mid] < t) lo = mid + 1; else hi = mid; }
    const cands = [G[lo], G[lo - 1]].filter((v) => v !== undefined);
    return cands.reduce((best, v) => (Math.abs(v - t) < Math.abs(best - t) ? v : best));
  };

  // Why scene i cannot be `len` seconds long, or null when it can.
  const refuse = (i, len) => {
    const c = sorted[i];
    if (locked[c.id] && Math.abs(len - len0[i]) > EPS) return `${locked[c.id]} (its length cannot change)`;
    if (voiceMin[c.id] != null && len < Math.min(voiceMin[c.id], len0[i]) - EPS) return "voiceover would be cut off";
    if (len < Math.min(minLength, len0[i]) - EPS) return "scene would be too short";
    if (len > len0[i] + EPS && c.kind !== "image") {
      const room = sourceLengths[c.id];
      if (room == null || !Number.isFinite(room)) return "can't stretch this clip: its length is unknown";
      if ((Number(c.trimStart) || 0) + len * speedOf(c) > room + EPS) return "can't stretch this clip past its source";
    }
    return null;
  };

  for (let k = 0; k < n - 1; k++) {
    const left = sorted[k], right = sorted[k + 1];
    const b = start0[k + 1];
    const cut = { index: k, fromTime: b, toTime: b, delta: 0, status: "flagged", reason: "", leftId: left.id, rightId: right.id };
    cuts.push(cut);

    if (Math.abs(start0[k] + len0[k] - start0[k + 1]) > GAP_TOLERANCE) { cut.reason = "there is a gap before the next scene"; continue; }
    const c = nearest(b);
    if (c == null) { cut.reason = "no beats found for the music"; continue; }
    if (Math.abs(c - b) > interval) { cut.reason = "outside the part of the music that has beats"; continue; }
    if (Math.abs(c - b) < ALIGNED) { cut.status = "aligned"; continue; }

    const why = refuse(k, c - startNew[k]) || refuse(k + 1, start0[k + 1] + len0[k + 1] - c);
    if (why) { cut.reason = why; continue; }
    endNew[k] = c; startNew[k + 1] = c;
    cut.toTime = c; cut.delta = c - b; cut.status = "snapped";
  }

  const changes = [];
  sorted.forEach((c, i) => {
    const length = endNew[i] - startNew[i];
    if (Math.abs(startNew[i] - start0[i]) > EPS || Math.abs(length - len0[i]) > EPS) changes.push({ clipId: c.id, startTime: startNew[i], length });
  });
  const count = (s) => cuts.filter((c) => c.status === s).length;
  return { cuts, changes, summary: { snapped: count("snapped"), aligned: count("aligned"), flagged: count("flagged") } };
}

// The plan applied to clip objects, the way the timeline stores a trimmed clip (utils/clipTiming.js):
// trimEnd = trimStart + length on the timeline, sourceDuration = length * speed. Input order is kept.
export function applyPlanToClips(clips, plan) {
  const by = new Map((plan?.changes || []).map((c) => [c.clipId, c]));
  return clips.map((c) => {
    const ch = by.get(c.id);
    if (!ch) return c;
    return { ...c, startTime: ch.startTime, duration: ch.length, trimEnd: (Number(c.trimStart) || 0) + ch.length, sourceDuration: ch.length * speedOf(c) };
  });
}

// What planSnap needs, read from the editor's timeline state and scenes.
//   voiceMin: a scene must stay at least as long as its voiceover needs (it starts 0.15 s into the scene)
//   locked:   lip-synced scenes (the speech is in the video) and avatar scenes never change length
export const VOICEOVER_LEAD = 0.15;
const IMAGE_URL = /\.(png|jpe?g|gif|webp|avif|bmp|svg)(\?|#|$)/i;

export function buildSnapInputs({ timelineState, scenes = [] }) {
  const tracks = timelineState?.tracks || [];
  const track = (key) => tracks.find((t) => t.key === key)?.clips || [];
  const clips = [...track("video")].sort((a, b) => (a.startTime || 0) - (b.startTime || 0)).map((c, i) => ({
    id: c.id, sceneId: c.sceneId, startTime: c.startTime || 0, trimStart: c.trimStart || 0, trimEnd: c.trimEnd ?? ((c.trimStart || 0) + (c.duration || 0)),
    speed: c.speed || 1, src: c.src, kind: IMAGE_URL.test(String(c.src || "")) || c.type === "image" ? "image" : "video", number: i + 1,
  }));
  const musicClip = track("music")[0] || null;
  const music = musicClip && musicClip.src ? { src: musicClip.src, label: musicClip.label || "Music", startTime: musicClip.startTime || 0, trimStart: musicClip.trimStart || 0, trimEnd: musicClip.trimEnd ?? ((musicClip.trimStart || 0) + (musicClip.duration || 0)) } : null;
  const voiceMin = {}, locked = {};
  for (const c of clips) {
    if (c.sceneId == null) continue;
    const need = track("voiceover").filter((v) => String(v.sceneId) === String(c.sceneId)).map((v) => VOICEOVER_LEAD + ((v.trimEnd ?? 0) - (v.trimStart || 0)));
    if (need.length) voiceMin[c.id] = Math.max(...need);
    const scene = (scenes || []).find((s) => String(s.id) === String(c.sceneId));
    if (scene?.lipSynced) locked[c.id] = "lip-synced scene";
    else if (track("avatar").some((a) => String(a.sceneId) === String(c.sceneId))) locked[c.id] = "avatar scene";
  }
  return { music, clips, voiceMin, locked };
}
