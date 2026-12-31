// timelineReducer.js
// Drop into: src/reducers/timelineReducer.js
//
// Single source of truth for all sequencer track / clip / join state.
// Used by EditorV2.jsx (parallel build) — does NOT touch Editor.jsx.

import { anchorVoiceoverClips } from "../utils/sceneAutoFit.js";
import { splitClip, sourceSeconds } from "../utils/clipTiming.js";
import { importedSceneLength } from "../utils/voiceGap.js";
import { packVideoTrack, actionTouchesVideo } from "../utils/videoPack.js";
import { insertHookCard, removeHookCard, hookCardDeletedBy } from "../utils/hookCard.js";

export const TRACK_TYPES = {
  VIDEO:     { id: 0, key: "video",     label: "Video",    icon: "🎬", color: "#7c3aed", kind: "video" },
  BROLL:     { id: 1, key: "broll",     label: "B-Roll",   icon: "📽",  color: "#3b82f6", kind: "video" },
  FX:        { id: 2, key: "fx",        label: "FX",       icon: "✨",  color: "#ec4899", kind: "fx"    },
  AVATAR:    { id: 3, key: "avatar",    label: "Avatar",   icon: "👤",  color: "#06b6d4", kind: "avatar" },
  VOICEOVER: { id: 4, key: "voiceover", label: "Voice",    icon: "🎤",  color: "#22c55e", kind: "audio" },
  MUSIC:     { id: 5, key: "music",     label: "Music",    icon: "🎵",  color: "#8b5cf6", kind: "audio" },
  SFX:       { id: 6, key: "sfx",       label: "SFX",      icon: "🔊",  color: "#f59e0b", kind: "audio" },
};

// CapCut-precedent preset names (see docs/competitive-feature-parity-scoping.md
// item 2). `frac` values are the portion of the clip's CURRENT span each
// segment occupies, front-to-back, and must sum to 1 (SPEED_RAMP_PRESET
// below derives the last segment's boundary implicitly from the others).
export const SPEED_RAMP_PRESETS = {
  "ramp-up":     { label: "Ramp Up",     segments: [{ frac: 0.34, speed: 0.5 }, { frac: 0.66, speed: 1.5 }] },
  "ramp-down":   { label: "Ramp Down",   segments: [{ frac: 0.34, speed: 1.5 }, { frac: 0.66, speed: 0.5 }] },
  "bullet-time": { label: "Bullet Time", segments: [{ frac: 0.34, speed: 1 }, { frac: 0.32, speed: 0.3 }, { frac: 0.34, speed: 1 }] },
};

// ─── helpers ─────────────────────────────────────────────────────────────────

let _idCounter = Date.now();
export function newId(prefix = "clip") {
  return `${prefix}_${(++_idCounter).toString(36)}`;
}

/** Make a blank clip on a given track */
export function makeClip(overrides = {}) {
  return {
    id:         newId("clip"),
    trackKey:   "video",        // key from TRACK_TYPES
    startTime:  0,              // position on timeline (seconds)
    duration:   3,              // after trim
    trimStart:  0,              // seconds trimmed from head
    trimEnd:    3,              // = original duration minus tail trim
    src:        "",
    type:       "video",        // 'video' | 'audio' | 'image' | 'fx'
    volume:     100,            // 0–100
    fadeIn:     0,              // px (matches existing FadeHandle contract)
    fadeOut:    0,
    speed:      1,              // 0.25 | 0.5 | 1 | 1.5 | 2
    // Fixed anchor set once when the clip is created from real media with a
    // known native duration (importFromScenes, handleDrop, etc) -- SPEED_CLIP
    // must always derive from this, never from the current (possibly already
    // sped-up) trimEnd, or repeated speed changes on the same clip compound
    // errors (see the SPEED_CLIP case below).
    sourceDuration: null,
    // Set only by SPEED_RAMP_PRESET, purely a UI label ("this segment is
    // part of a Ramp Up") -- render.js/export never reads it, each segment's
    // flat `speed` above is the only thing that actually affects playback.
    speedRampPreset: null,
    muted:      false,
    // Volume automation: null = flat `volume` applies as-is (unchanged legacy
    // behavior). When length >= 2, each point's `v` (0-100) is a percentage of
    // `volume` (the ceiling), not an absolute level — see SET_VOLUME_POINTS.
    // `t` is seconds local to the clip's trimmed span (0 = trimStart).
    volumePoints: null,
    thumbnail:  "",
    label:      "",
    // legacy scene compat fields (populated when importing from scenes[])
    sceneId:    null,
    captionsEnabled: true,
    voiceoverUrl:    "",
    narration:       "",
    // Position/size for broll clips (same xPct/yPct/sizePct convention as fx
    // clips — see TextPanel.jsx/EditorV2.jsx). Deliberately NOT defaulted
    // here: undefined means "full-frame" (today's only behavior) in both the
    // live preview and the ffmpeg export. Only set via UPDATE_CLIP once a
    // user actually drags/resizes a broll clip in the preview canvas.
    // Stage 2: enterAnim/exitAnim ("slide"|"fade"|"spin"|undefined),
    // independent fields (not fx's single combined enum) so enter and exit
    // can differ — e.g. slide in, fade out. Only take effect server-side
    // when position/size are ALSO set (render.js gates on
    // hasCustomBrollPosition).
    // enterDirection/exitDirection ("left"|"right"|"top"|"bottom"|undefined)
    // only matter when the respective anim is "slide" — independent per
    // enter/exit, same as the anim fields themselves. Undefined defaults to
    // "bottom" (render.js and the live preview both apply this fallback),
    // matching slide's original hardcoded direction exactly, so clips saved
    // before directions existed keep rendering identically. Spin has no
    // direction option yet (fixed rotation sense both ways).
    ...overrides,
  };
}

/** Make a join (transition) between two clips */
export function makeJoin(overrides = {}) {
  return {
    id:          newId("join"),
    afterClipId: "",            // id of the clip this transition follows
    type:        "cut",         // 'cut'|'dissolve'|'wipe-left'|'wipe-right'|'zoom-in'|'zoom-out'|'fade-black'
    duration:    0.5,           // seconds
    ...overrides,
  };
}

/** Initial empty timeline state */
export function makeInitialState() {
  return {
    tracks: Object.values(TRACK_TYPES).map(t => ({
      key:    t.key,
      label:  t.label,
      icon:   t.icon,
      color:  t.color,
      kind:   t.kind,
      clips:  [],
    })),
    joins:    [],               // transition objects
    playhead: 0,                // seconds
    selected: null,             // selected clip id
    snap:     true,             // magnetic snap enabled
  };
}

// ─── import from legacy scenes[] ─────────────────────────────────────────────

/**
 * Convert the existing scenes[] array into timeline state.
 * Main video track gets one clip per scene, placed sequentially.
 * Voice track gets one clip per scene that has a voiceoverUrl.
 * Music track gets one spanning clip if globalMusicUrl is set.
 */
export function importFromScenes(scenes = [], globalMusicUrl = "", globalMusicName = "") {
  const state = makeInitialState();
  let cursor = 0;

  const videoTrack     = state.tracks.find(t => t.key === "video");
  const avatarTrack    = state.tracks.find(t => t.key === "avatar");
  const voiceTrack     = state.tracks.find(t => t.key === "voiceover");
  const musicTrack     = state.tracks.find(t => t.key === "music");
  const sfxTrack       = state.tracks.find(t => t.key === "sfx");

  scenes.forEach((sc, i) => {
    const voDur  = Number(sc.voiceoverDuration) || 0;
    // The block's length (utils/voiceGap.js importedSceneLength): the clip's
    // duration, its played span (trimEnd - trimStart, which is what the export
    // is sent) and the next block's start are all this one number. A voice
    // that outruns the trimmed video lengthens the block; a video longer than
    // its voice keeps its full length.
    const dur    = importedSceneLength(sc);
    const trimStart = Number(sc.trimStart) || 0;
    const clip = makeClip({
      trackKey:        "video",
      startTime:       cursor,
      duration:        dur,
      trimStart,
      trimEnd:         trimStart + dur,
      sourceDuration:  dur,
      src:             sc.mediaUrl || sc.url || "",
      type:            "video",
      volume:          Number(sc.volume   ?? 100),
      fadeIn:          Number(sc.fadeIn   || 0),
      fadeOut:         Number(sc.fadeOut  || 0),
      muted:           !!sc.muted,
      thumbnail:       sc.thumbnail || sc.mediaUrl || "",
      label:           `S${i + 1}`,
      sceneId:         sc.id,
      ...(sc.hookCard ? { hookCard: true } : {}),
      captionsEnabled: sc.captionsEnabled !== false,
      voiceoverUrl:    sc.voiceoverUrl || "",
      // sc.action is the internal AI generation prompt, never user-facing --
      // falling back to it here silently turned "no narration" into "caption
      // reads the raw prompt text" at export time. No narration means no
      // caption, same as normalizeScene's own narration field (no action
      // fallback there either).
      narration:       sc.narration || "",
      // Stored on the clip in its own right (not as a narration fallback,
      // see above) so it's present from creation rather than only appearing
      // after handleSetScenes's first narration/action sync in EditorV2.jsx.
      action:          sc.action || "",
    });
    videoTrack.clips.push(clip);

    if (sc.avatar_video_url && sc.avatar_status === "completed") {
      avatarTrack.clips.push(makeClip({
        trackKey:  "avatar",
        startTime: cursor,
        duration:  dur,
        trimStart: 0,
        trimEnd:   dur,
        sourceDuration: dur,
        src:       sc.avatar_video_url,
        type:      "video",
        volume:    0,
        label:     `AV S${i + 1}`,
        sceneId:   sc.id,
        avatarPosition: sc.avatar_position || "bottom-right",
      }));
    }

    if (sc.voiceoverUrl) {
      voiceTrack.clips.push(makeClip({
        trackKey:  "voiceover",
        startTime: cursor + 0.15,
        duration:  voDur > 0 ? voDur : dur,
        trimStart: 0,
        trimEnd:   voDur > 0 ? voDur : dur,
        sourceDuration: voDur > 0 ? voDur : dur,
        src:       sc.voiceoverUrl,
        type:      "audio",
        volume:    100,
        label:     `VO S${i + 1}`,
        sceneId:   sc.id,
        // a lip-synced scene's voice is baked into its video: the editor does not let it be moved, trimmed or split
        // (the export ignores trim/offset for it)
        ...(sc.lipSynced ? { lipSynced: true } : {}),
      }));
    }

    if (sc.sfxUrl) {
      sfxTrack.clips.push(makeClip({
        trackKey:  "sfx",
        startTime: cursor,
        duration:  dur,
        trimStart: 0,
        trimEnd:   dur,
        sourceDuration: dur,
        src:       sc.sfxUrl,
        type:      "audio",
        volume:    80,
        label:     sc.sfxName || "SFX",
        sceneId:   sc.id,
      }));
    }

    cursor += dur;
  });

  if (globalMusicUrl) {
    musicTrack.clips.push(makeClip({
      trackKey:  "music",
      startTime: 0,
      duration:  cursor || 1,
      trimStart: 0,
      trimEnd:   cursor || 1,
      sourceDuration: cursor || 1,
      src:       globalMusicUrl,
      type:      "audio",
      volume:    60,
      label:     globalMusicName || "Music",
    }));
  }

  return state;
}

// ─── computed selectors ───────────────────────────────────────────────────────

/** Total duration = end of last clip across all tracks */
export function totalDuration(state) {
  let max = 0;
  for (const track of state.tracks) {
    for (const clip of track.clips) {
      const end = clip.startTime + (clip.trimEnd - clip.trimStart);
      if (end > max) max = end;
    }
  }
  return max;
}

/** Snap targets: playhead + all clip edges */
export function snapTargets(state, excludeClipId = null) {
  const targets = new Set([state.playhead]);
  for (const track of state.tracks) {
    for (const clip of track.clips) {
      if (clip.id === excludeClipId) continue;
      targets.add(clip.startTime);
      targets.add(clip.startTime + (clip.trimEnd - clip.trimStart));
    }
  }
  return [...targets].sort((a, b) => a - b);
}

/** Piecewise-linear interpolation of a volume envelope at time t (seconds,
 *  local to the clip). Holds flat before the first / after the last point.
 *  Returns 100 (no attenuation) when points is null/empty/length 1. */
export { evalVolumeEnvelope } from "../utils/clipTiming.js"; // one implementation, shared with the clip-cutting helpers

/** Overlap duration (seconds) between two ranges; <= 0 means no overlap. */
export function rangesOverlapDuration(aStart, aEnd, bStart, bEnd) {
  return Math.min(aEnd, bEnd) - Math.max(aStart, bStart);
}

/** True if a proposed [start, start+duration) span overlaps any clip already
 *  on the given track (excluding excludeClipId, e.g. the clip being moved). */
export function clipOverlapsTrack(track, start, duration, excludeClipId = null) {
  const end = start + duration;
  return (track?.clips || []).some(c => {
    if (c.id === excludeClipId) return false;
    const cStart = c.startTime || 0;
    const cEnd   = cStart + ((c.trimEnd ?? c.duration ?? 0) - (c.trimStart ?? 0));
    return rangesOverlapDuration(start, end, cStart, cEnd) > 0;
  });
}

/** Find nearest snap target within threshold (seconds) */
export function nearestSnap(value, targets, thresholdSec = 0.15) {
  let best = null, bestDist = Infinity;
  for (const t of targets) {
    const d = Math.abs(value - t);
    if (d < bestDist) { bestDist = d; best = t; }
  }
  return bestDist <= thresholdSec ? best : null;
}

/** Teleport a single VO clip's startTime to match its paired VIDEO clip */
function snapVoToScene(tracks, voClipId) {
  const voiceTrack = tracks.find(t => t.key === "voiceover");
  const videoTrack = tracks.find(t => t.key === "video");
  if (!voiceTrack || !videoTrack) return tracks;
  const voClip = voiceTrack.clips.find(c => c.id === voClipId);
  if (!voClip || !voClip.sceneId) return tracks;
  const videoClip = videoTrack.clips.find(c => c.sceneId === voClip.sceneId);
  if (!videoClip) return tracks;
  return tracks.map(t => {
    if (t.key !== "voiceover") return t;
    return { ...t, clips: t.clips.map(c => c.id === voClipId ? { ...c, startTime: videoClip.startTime } : c) };
  });
}

// ─── reducer ─────────────────────────────────────────────────────────────────

// ── Voiceover rules (the editor and the export must agree: see utils/voiceoverExport.js) ──
const voiceClip = (state, clipId) => state.tracks.find(t => t.key === "voiceover")?.clips.find(c => c.id === clipId) || null;
// a lip-synced scene's voice is baked into its video: it cannot be moved, trimmed or split
const isLockedVoice = (state, clipId) => !!voiceClip(state, clipId)?.lipSynced;
const clipLen = (c) => (Number(c.trimEnd) || 0) - (Number(c.trimStart) || 0);
// a voice never starts before its scene, and always starts inside it
export function voiceStartBounds(videoClips, sceneId) {
  const g = (videoClips || []).filter(c => sceneId != null && String(c.sceneId) === String(sceneId))
    .sort((a, b) => a.startTime - b.startTime);
  if (!g.length) return null;
  const lo = g[0].startTime;
  const last = g[g.length - 1];
  return { lo, hi: Math.max(lo, last.startTime + clipLen(last) - 0.1) };
}
function clampVoiceStart(state, vo, startTime) {
  const b = voiceStartBounds(state.tracks.find(t => t.key === "video")?.clips, vo.sceneId);
  if (!b) return Math.max(0, startTime);
  return Math.min(b.hi, Math.max(b.lo, startTime));
}
// Video blocks stay end to end (utils/videoPack.js): after any action that
// deletes, trims, re-speeds or moves a video block, the track is repacked and
// each scene's voiceover/avatar follows its scene.
export function timelineReducer(state, action) {
  const next = baseTimelineReducer(state, action);
  if (next === state || !actionTouchesVideo(state, next, action)) return next;
  const tracks = packVideoTrack(next.tracks, state.tracks);
  return tracks === next.tracks ? next : { ...next, tracks };
}
function baseTimelineReducer(state, action) {
  switch (action.type) {

    // ── clip CRUD ──────────────────────────────────────────────────────────

    case "ADD_CLIP": {
      // action: { clip } — clip.trackKey must be set
      const tracks = state.tracks.map(t =>
        t.key === action.clip.trackKey
          ? {
              ...t,
              clips: action.clip.sceneId == null
                ? [...t.clips, action.clip]
                : [
                    ...t.clips.filter(c => c.sceneId !== action.clip.sceneId),
                    action.clip,
                  ],
            }
          : t
      );
      return { ...state, tracks };
    }

    case "UPDATE_CLIP": {
      // action: { clipId, changes }
      const tracks = state.tracks.map(t => ({
        ...t,
        clips: t.clips.map(c =>
          c.id === action.clipId ? { ...c, ...action.changes } : c
        ),
      }));
      return { ...state, tracks };
    }

    // action: { clipId, changes } — like UPDATE_CLIP, but when `changes.duration`
    // differs from the clip's current duration, every clip on every track whose
    // startTime is at or after this clip's end gets shifted by the same delta.
    // Without this, scenes created with a placeholder duration (e.g. PPT-path
    // scenes default to 3s before their real voiceover/video duration is known)
    // get resized in place once the real duration arrives, but every later clip
    // keeps its stale cumulative startTime — producing visual overlap on the
    // timeline even though the render pipeline (which recomputes positions from
    // each scene's own duration, never trusting stored startTime) is unaffected.
    case "RESIZE_CLIP_REFLOW": {
      let oldClip = null;
      for (const t of state.tracks) {
        const found = t.clips.find(c => c.id === action.clipId);
        if (found) { oldClip = found; break; }
      }
      if (!oldClip) return state;

      const oldDuration = Number(oldClip.duration) || 0;
      const newDuration = action.changes.duration !== undefined ? Number(action.changes.duration) || 0 : oldDuration;
      const delta = newDuration - oldDuration;
      const threshold = oldClip.startTime + oldDuration - 0.05; // small epsilon for float rounding

      const tracks = state.tracks.map(t => ({
        ...t,
        clips: t.clips.map(c => {
          if (c.id === action.clipId) return { ...c, ...action.changes };
          if (delta !== 0 && c.startTime >= threshold) {
            return { ...c, startTime: Math.max(0, c.startTime + delta) };
          }
          return c;
        }),
      }));
      return { ...state, tracks };
    }

    case "UPDATE_TRACK": {
      // action: { trackKey, changes }
      const tracks = state.tracks.map(t =>
        t.key === action.trackKey ? { ...t, ...action.changes } : t
      );
      return { ...state, tracks };
    }

    case "TRACK_MUTE": {
      // action: { trackKey }
      const tracks = state.tracks.map(t =>
        t.key === action.trackKey ? { ...t, muted: !t.muted } : t
      );
      return { ...state, tracks };
    }

    case "TRACK_VOLUME": {
      // action: { trackKey, volume }
      const tracks = state.tracks.map(t =>
        t.key === action.trackKey ? { ...t, volume: action.volume } : t
      );
      return { ...state, tracks };
    }

    case "INSERT_HOOK_CARD": {
      // action: { clip } — a video clip that goes on the start; every other clip makes room (utils/hookCard.js)
      return { ...state, tracks: insertHookCard(state.tracks, action.clip) };
    }

    case "DELETE_CLIP": {
      // action: { clipId }
      // Deleting the hook card that opens the reel moves everything it pushed later back again.
      const tracks = hookCardDeletedBy(action, state.tracks) != null ? removeHookCard(state.tracks, action.clipId) : state.tracks.map(t => ({
        ...t,
        clips: t.clips.filter(c => c.id !== action.clipId),
      }));
      const joins = state.joins.filter(
        j => j.afterClipId !== action.clipId
      );
      const selected = state.selected === action.clipId ? null : state.selected;
      return { ...state, tracks, joins, selected };
    }

    case "DUPLICATE_CLIP": {
      // action: { clipId }
      const tracks = state.tracks.map(t => {
        const idx = t.clips.findIndex(c => c.id === action.clipId);
        if (idx < 0) return t;
        const orig = t.clips[idx];
        const clone = { ...orig, id: newId("clip"), startTime: orig.startTime + (orig.trimEnd - orig.trimStart) + 0.05 };
        const clips = [...t.clips];
        clips.splice(idx + 1, 0, clone);
        return { ...t, clips };
      });
      return { ...state, tracks };
    }

    case "SPLIT_CLIP": {
      // action: { clipId, atTime } — split clip at absolute timeline time
      const { clipId, atTime } = action;
      if (isLockedVoice(state, clipId)) return state;
      const tracks = state.tracks.map(t => {
        const idx = t.clips.findIndex(c => c.id === clipId);
        if (idx < 0) return t;
        // utils/clipTiming.js: keeps each half's source position and
        // sourceDuration right (both used to be copied from the whole clip).
        const halves = splitClip(t.clips[idx], atTime, newId("clip"));
        if (!halves) return t;
        const clips = [...t.clips];
        clips.splice(idx, 1, ...halves);
        return { ...t, clips };
      });
      return { ...state, tracks };
    }

    case "MOVE_CLIP": {
      // action: { clipId, startTime, trackKey? }
      const { clipId, startTime, trackKey } = action;

      if (!trackKey) {
        // same track move
        if (isLockedVoice(state, clipId)) return state;
        const vo = voiceClip(state, clipId);
        const at = vo ? clampVoiceStart(state, vo, startTime) : Math.max(0, startTime);
        const tracks = state.tracks.map(t => ({
          ...t,
          clips: t.clips.map(c => c.id === clipId ? { ...c, startTime: at } : c),
        }));
        return { ...state, tracks };
      }

      // cross-track move
      let movedClip = null;
      let tracks = state.tracks.map(t => {
        const clip = t.clips.find(c => c.id === clipId);
        if (clip) movedClip = { ...clip, trackKey, startTime: Math.max(0, startTime) };
        return { ...t, clips: t.clips.filter(c => c.id !== clipId) };
      });
      if (movedClip) {
        tracks = tracks.map(t =>
          t.key === trackKey ? { ...t, clips: [...t.clips, movedClip] } : t
        );
      }
      return { ...state, tracks };
    }

    case "REORDER_CLIPS": {
      // action: { trackKey, fromIdx, toIdx }
      const { trackKey, fromIdx, toIdx } = action;
      const tracks = state.tracks.map(t => {
        if (t.key !== trackKey) return t;
        const clips = [...t.clips];
        const [moved] = clips.splice(fromIdx, 1);
        clips.splice(toIdx, 0, moved);
        // reflow startTimes after reorder
        let cursor = 0;
        const reflowed = clips.map(c => {
          const dur = c.trimEnd - c.trimStart;
          const next = { ...c, startTime: cursor };
          cursor += dur;
          return next;
        });
        return { ...t, clips: reflowed };
      });
      return { ...state, tracks };
    }

    // ── trim / fade / volume ───────────────────────────────────────────────

    // Snap cuts to beat: the scenes' new starts and lengths, all at once (so one undo step). Same rewrite as
    // a trim (trimEnd = trimStart + length, sourceDuration = length * speed); each scene keeps its in-point.
    // Voiceovers re-anchor to their scene's new start; music, SFX and overlays stay where they are.
    case "SNAP_CUTS_TO_BEAT": {
      const changes = Array.isArray(action.changes) ? action.changes : [];
      if (!changes.length) return state;
      const by = new Map(changes.map((c) => [c.clipId, c]));
      let tracks = state.tracks.map((t) => {
        if (t.key !== "video") return t;
        return {
          ...t,
          clips: t.clips.map((c) => {
            const ch = by.get(c.id);
            if (!ch) return c;
            const speed = Number(c.speed) > 0 ? Number(c.speed) : 1;
            return { ...c, startTime: ch.startTime, duration: ch.length, trimEnd: (Number(c.trimStart) || 0) + ch.length, sourceDuration: ch.length * speed };
          }),
        };
      });
      tracks = anchorVoiceoverClips(tracks);
      return { ...state, tracks };
    }

    case "TRIM_CLIP": {
      // action: { clipId, trimStart, trimEnd }
      // sourceDuration follows the trims: the export and every later speed
      // change read it (see utils/clipTiming.js).
      if (isLockedVoice(state, action.clipId)) return state;
      const tracks = state.tracks.map(t => ({
        ...t,
        clips: t.clips.map(c => {
          if (c.id !== action.clipId) return c;
          const speed = Number(c.speed) > 0 ? Number(c.speed) : 1;
          return { ...c, trimStart: action.trimStart, trimEnd: action.trimEnd,
            sourceDuration: (action.trimEnd - action.trimStart) * speed,
            // a left trim re-cuts the volume points (utils/clipTiming trimVolumePointsStart); none given = unchanged
            ...(action.volumePoints !== undefined ? { volumePoints: action.volumePoints } : {}) };
        }),
      }));
      return { ...state, tracks };
    }

    case "FADE_CLIP": {
      // action: { clipId, side: 'in'|'out', value }
      return timelineReducer(state, {
        type: "UPDATE_CLIP",
        clipId: action.clipId,
        changes: { [action.side === "in" ? "fadeIn" : "fadeOut"]: action.value },
      });
    }

    case "VOLUME_CLIP": {
      return timelineReducer(state, {
        type: "UPDATE_CLIP",
        clipId: action.clipId,
        changes: { volume: action.volume },
      });
    }

    case "SET_VOLUME_POINTS": {
      // action: { clipId, points } — points: Array<{t,v}>|null, full replace
      return timelineReducer(state, {
        type: "UPDATE_CLIP",
        clipId: action.clipId,
        changes: { volumePoints: action.points },
      });
    }

    case "SPEED_CLIP": {
      // action: { clipId, speed } — adjusts effective duration
      const speed = action.speed;
      const tracks = state.tracks.map(t => ({
        ...t,
        clips: t.clips.map(c => {
          if (c.id !== action.clipId) return c;
          // Seconds of source this clip plays (utils/clipTiming.js): the
          // sourceDuration anchor while it matches the trims, else
          // (trimEnd - trimStart) x current speed. Either way it's the same
          // source span on every repeated speed change, so nothing compounds,
          // and a clip with no or a stale sourceDuration (split or trimmed
          // before this fix) keeps its own length instead of the whole clip's.
          const rawDur = sourceSeconds(c);
          const newDur = rawDur / speed;
          return { ...c, speed, duration: newDur, trimEnd: c.trimStart + newDur, sourceDuration: rawDur };
        }),
      }));
      return { ...state, tracks };
    }

    case "SPEED_RAMP_PRESET": {
      // action: { clipId, preset } -- preset key into SPEED_RAMP_PRESETS.
      // Deliberately a fixed set of preset curves (CapCut-precedent naming),
      // NOT a freeform draggable speed-vs-time curve editor like
      // VolumeEnvelope: a true continuous curve needs live preview to
      // integrate speed(t) over time (today's playbackRate/currentTime
      // per-tick logic only does a flat multiply) and an export-side ffmpeg
      // time-warp with no existing precedent (setpts supports expressions,
      // but a correct one here is the integral of 1/speed(t), not a
      // per-frame plug-in the way volume's linear filter is) -- real new
      // architecture on both ends, too much risk for the editing surface
      // real paying users depend on. A preset instead reuses SLOW_MO_REGION's
      // exact split-into-flat-speed-segments approach (proven, already in
      // production), so live preview and export both work with ZERO new
      // code on either side -- each resulting segment is just an ordinary
      // clip with a flat `speed`, identical to one a user set by hand.
      const preset = SPEED_RAMP_PRESETS[action.preset];
      if (!preset) return state;
      const tracks = state.tracks.map(t => {
        if (t.key !== "video") return t;
        const target = t.clips.find(c => c.id === action.clipId);
        if (!target) return t;
        // Boundaries computed off the clip's CURRENT effective (already
        // trimmed/sped) span -- same "act on what's visible now" convention
        // as SLOW_MO_REGION's loop-region selection, not the fixed
        // sourceDuration anchor (that anchor is for compounding-error
        // protection on repeated speed edits to the SAME piece, not for
        // deciding where a NEW split should land).
        const span = target.trimEnd - target.trimStart;
        let acc = 0;
        const boundaries = [];
        for (let i = 0; i < preset.segments.length - 1; i++) {
          acc += preset.segments[i].frac;
          boundaries.push(target.startTime + acc * span);
        }
        function splitOne(clips, atTime, sourceId) {
          const idx = clips.findIndex(c =>
            c.id === sourceId &&
            atTime > c.startTime + 0.05 &&
            atTime < c.startTime + (c.trimEnd - c.trimStart) - 0.05
          );
          if (idx < 0) return { clips, rightId: sourceId };
          const rightId = newId("clip");
          const halves = splitClip(clips[idx], atTime, rightId, 0.05);
          if (!halves) return { clips, rightId: sourceId };
          const next = [...clips];
          next.splice(idx, 1, ...halves);
          return { clips: next, rightId };
        }
        let clips = t.clips;
        let currentId = action.clipId;
        const segmentIds = [];
        for (const atTime of boundaries) {
          const result = splitOne(clips, atTime, currentId);
          clips = result.clips;
          segmentIds.push(currentId);
          currentId = result.rightId;
        }
        segmentIds.push(currentId);
        clips = clips.map(c => {
          const segIdx = segmentIds.indexOf(c.id);
          if (segIdx < 0) return c;
          const segSpeed = preset.segments[segIdx].speed;
          const rawDur = sourceSeconds(c);
          const newDur = rawDur / segSpeed;
          return { ...c, speed: segSpeed, duration: newDur, trimEnd: c.trimStart + newDur, sourceDuration: rawDur, speedRampPreset: action.preset };
        });
        return { ...t, clips };
      });
      return { ...state, tracks };
    }

    case "REORDER_SCENE_CLIPS": {
      // action: { sceneOrder } — array of scene ids in the new display
      // order (from moveScene, EditorV2.jsx). Repositions video/voiceover
      // track clips to match, grouping by sceneId so a split scene's
      // multiple clips move together and keep their internal spacing
      // (trim/speed edits untouched, only startTime shifts).
      const { sceneOrder } = action;
      const tracks = state.tracks.map(t => {
        if (t.key !== "video" && t.key !== "voiceover") return t;
        const groups = new Map();
        for (const c of t.clips) {
          const key = c.sceneId ?? `__no_scene_${c.id}`;
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(c);
        }
        const orderedKeys = [
          ...sceneOrder,
          ...[...groups.keys()].filter(k => !sceneOrder.includes(k)),
        ];
        let cursor = 0;
        const newClips = [];
        for (const key of orderedKeys) {
          const group = groups.get(key);
          if (!group || !group.length) continue;
          group.sort((a, b) => a.startTime - b.startTime);
          const groupStart = group[0].startTime;
          let groupDur = 0;
          for (const c of group) {
            const offset = c.startTime - groupStart;
            newClips.push({ ...c, startTime: cursor + offset });
            groupDur = Math.max(groupDur, offset + (c.trimEnd - c.trimStart));
          }
          cursor += groupDur;
        }
        return { ...t, clips: newClips };
      });
      return { ...state, tracks };
    }

    case "SLOW_MO_REGION": {
      // action: { loopIn, loopOut } — the sequencer toolbar's "0.5×" button
      // dispatches this once a loop region is set + enabled, but this case
      // never existed: the button was reachable and genuinely enabled under
      // the right condition, yet clicking it silently did nothing (found
      // 2026-08-17 while re-auditing the "dead 0.5× button" finding from the
      // tool tutorial campaign — it isn't dead, it's just unimplemented).
      // Splits the video-track clip(s) at the region boundaries (same math
      // as SPLIT_CLIP), then applies 0.5x speed to whichever resulting
      // segment(s) land fully inside the region (same math as SPEED_CLIP).
      // Does not reflow clips after the region, matching SPEED_CLIP's
      // existing single-clip precedent.
      const { loopIn, loopOut } = action;
      const tracks = state.tracks.map(t => {
        if (t.key !== "video") return t;
        function splitAt(clips, atTime) {
          const idx = clips.findIndex(c =>
            atTime > c.startTime + 0.05 &&
            atTime < c.startTime + (c.trimEnd - c.trimStart) - 0.05
          );
          if (idx < 0) return clips;
          const halves = splitClip(clips[idx], atTime, newId("clip"), 0.05);
          if (!halves) return clips;
          const next = [...clips];
          next.splice(idx, 1, ...halves);
          return next;
        }
        let clips = splitAt(t.clips, loopIn);
        clips = splitAt(clips, loopOut);
        clips = clips.map(c => {
          const cEnd = c.startTime + (c.trimEnd - c.trimStart);
          const inside = c.startTime >= loopIn - 0.05 && cEnd <= loopOut + 0.05;
          if (!inside) return c;
          const rawDur = sourceSeconds(c);
          const newDur = rawDur / 0.5;
          return { ...c, speed: 0.5, duration: newDur, trimEnd: c.trimStart + newDur, sourceDuration: rawDur };
        });
        return { ...t, clips };
      });
      return { ...state, tracks };
    }

    // ── joins (transitions) ────────────────────────────────────────────────

    case "SET_JOIN": {
      // action: { afterClipId, type, duration }
      const exists = state.joins.find(j => j.afterClipId === action.afterClipId);
      const join = exists
        ? { ...exists, type: action.joinType, duration: action.duration }
        : makeJoin({ afterClipId: action.afterClipId, type: action.joinType, duration: action.duration });
      const joins = exists
        ? state.joins.map(j => j.afterClipId === action.afterClipId ? join : j)
        : [...state.joins, join];
      return { ...state, joins };
    }

    case "REMOVE_JOIN": {
      return { ...state, joins: state.joins.filter(j => j.afterClipId !== action.afterClipId) };
    }

    // ── playhead / selection ───────────────────────────────────────────────

    case "SEEK": {
      return { ...state, playhead: Math.max(0, action.time) };
    }

    case "SELECT": {
      return { ...state, selected: action.clipId ?? null };
    }

    case "TOGGLE_SNAP": {
      return { ...state, snap: !state.snap };
    }

    case "SNAP_VO_TO_SCENE": {
      // action: { clipId }
      return { ...state, tracks: snapVoToScene(state.tracks, action.clipId) };
    }

    case "SNAP_ALL_VO_TO_SCENES": {
      const voiceTrack = state.tracks.find(t => t.key === "voiceover");
      if (!voiceTrack) return state;
      let tracks = state.tracks;
      for (const c of voiceTrack.clips) { tracks = snapVoToScene(tracks, c.id); }
      return { ...state, tracks };
    }

    // ── bulk import ────────────────────────────────────────────────────────

    case "IMPORT_SCENES": {
      // action: { scenes, globalMusicUrl, globalMusicName }
      return importFromScenes(action.scenes, action.globalMusicUrl, action.globalMusicName);
    }

    case "LOAD_STATE": {
      // action: { state } — hydrate from backend JSON
      // Normalize stem tracks saved by backend (use id field) to frontend format (key field).
      const incoming = (action.state?.tracks || []).map(t => {
        if (!t.key && t.id) return { ...t, key: t.id };
        return t;
      });

      // Ensure all 7 base tracks always exist — seed empty defaults if missing from DB.
      // This prevents a stem-only save from wiping base tracks on reload, and also
      // backfills tracks added after a reel was first saved (e.g. `avatar`, added
      // when the avatar-overlay feature shipped — reels saved before that only have
      // 6 tracks in `incoming`, and this per-key fallback seeds the missing one).
      const BASE_DEFAULTS = {
        video:     { key:'video',     id:'video',     label:'VIDEO',  type:'video',  clips:[], volume:100, muted:false },
        broll:     { key:'broll',     id:'broll',     label:'B-ROLL', type:'broll',  clips:[], volume:100, muted:false },
        fx:        { key:'fx',        id:'fx',        label:'FX',     type:'fx',     clips:[], volume:100, muted:false },
        avatar:    { key:'avatar',    id:'avatar',    label:'AVATAR', type:'avatar', clips:[], volume:100, muted:false },
        voiceover: { key:'voiceover', id:'voiceover', label:'VOICE',  type:'audio',  clips:[], volume:100, muted:false },
        music:     { key:'music',     id:'music',     label:'MUSIC',  type:'audio',  clips:[], volume:100, muted:false },
        sfx:       { key:'sfx',       id:'sfx',       label:'SFX',    type:'audio',  clips:[], volume:100, muted:false },
      };
      const REQUIRED_BASES = ['video','broll','fx','avatar','voiceover','music','sfx'];
      const stemTracks = incoming.filter(t => (t.key || '').startsWith('stem-') || t.type === 'stem');
      const baseTracks = REQUIRED_BASES.map(k => incoming.find(t => t.key === k) || BASE_DEFAULTS[k]);
      // Stems sit after music, sfx stays last — located by key, not a hardcoded
      // index, since the base track list's length/order can change (e.g. AVATAR
      // was inserted into TRACK_TYPES after this logic was first written, which
      // silently broke a fixed baseTracks.slice(0,5)/baseTracks[5] version of this).
      const musicIdx   = baseTracks.findIndex(t => t.key === "music");
      const sfxTrack    = baseTracks.find(t => t.key === "sfx");
      const withoutSfx  = baseTracks.filter(t => t.key !== "sfx");
      const loadedTracks = [
        ...withoutSfx.slice(0, musicIdx + 1),
        ...stemTracks,
        ...withoutSfx.slice(musicIdx + 1),
        sfxTrack,
      ];

      return { ...makeInitialState(), ...action.state, tracks: loadedTracks };
    }

    // ── dynamic stem tracks (added after Music Studio separation) ─────────
    case "ADD_STEM_TRACKS": {
      // action.stems = [{ type, label, color, url, duration? }] — see Music.jsx's
      // resolvedStems construction, which is what actually populates this action.
      // Replaces any existing stem tracks, inserts after music track.
      const nonStemTracks = state.tracks.filter(t => !t.key.startsWith("stem-"));
      const stemTracks = (action.stems || []).map(stem => ({
        key:      `stem-${stem.type}`,
        label:    stem.label,
        icon:     stem.label.split(" ")[0],
        color:    stem.color,
        kind:     "audio",
        type:     "stem",
        stemType: stem.type,
        volume:   100,
        muted:    false,
        clips:    [makeClip({
          trackKey:  `stem-${stem.type}`,
          startTime: 0,
          duration:  stem.duration || 180,
          trimStart: 0,
          trimEnd:   stem.duration || 180,
          src:       stem.url,
          type:      "audio",
          volume:    100,
          label:     stem.label,
        })],
      }));
      const musicIdx = nonStemTracks.findIndex(t => t.key === "music");
      const insertAt = musicIdx >= 0 ? musicIdx + 1 : nonStemTracks.length;
      return {
        ...state,
        tracks: [
          ...nonStemTracks.slice(0, insertAt),
          ...stemTracks,
          ...nonStemTracks.slice(insertAt),
        ],
      };
    }

    // ── avatar overlay clips ───────────────────────────────────────────────
    case "ADD_AVATAR_CLIP": {
      // action: { sceneId, src, startTime, duration, avatarPosition }
      const { sceneId, src, startTime, duration, avatarPosition = "bottom-right" } = action;
      const clip = makeClip({
        trackKey: "avatar",
        startTime,
        duration,
        trimStart: 0,
        trimEnd:   duration,
        src,
        type:      "video",
        volume:    0,
        label:     "Avatar",
        sceneId,
        avatarPosition,
      });
      const tracks = state.tracks.map(t =>
        t.key === "avatar"
          ? { ...t, clips: [...t.clips.filter(c => c.sceneId !== sceneId), clip] }
          : t
      );
      return { ...state, tracks };
    }

    case "REMOVE_AVATAR_CLIP": {
      // action: { sceneId }
      const tracks = state.tracks.map(t =>
        t.key === "avatar"
          ? { ...t, clips: t.clips.filter(c => c.sceneId !== action.sceneId) }
          : t
      );
      return { ...state, tracks };
    }

    default:
      return state;
  }
}
