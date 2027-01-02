// SequencerPanel.jsx — V2 NLE Sequencer
// 6-track timeline wired to timelineReducer. DO NOT use in Editor.jsx (V1).
// Handles: clip rendering, playhead scrub, zoom, drag-drop from media panel,
//          trim handles, clip selection, split at playhead, mute/solo.

import React, {
  useRef, useState, useCallback, useEffect, useMemo, useLayoutEffect, memo,
} from "react";
import { createPortal } from "react-dom";
import HelpTooltip from "./HelpTooltip.jsx";
import { getAuthHeaders } from "../utils/auth.js";
import { creditErrorMessage } from "../utils/creditErrors.js";
import { storeSafeMessage } from "../utils/nativeApp.js";
import { usePlayheadTicker } from "../hooks/usePlayheadTicker.js";
import { PLATFORM_SAFE_ZONES, SAFE_ZONE_PLATFORMS } from "../data/platformSafeZones.js";
import {
  TRACK_TYPES, makeClip, totalDuration, snapTargets, nearestSnap, evalVolumeEnvelope,
  SPEED_RAMP_PRESETS, voiceStartBounds,
} from "../reducers/timelineReducer.js";
import { isDropAllowed, resolveTimelineDrop } from "../utils/timelineDrop.js";
import { AUDIO_CEILING_MULTIPLIERS } from "@shared/audioConstants.js";
import { TRANSITION_CATALOG, normalizeTransition } from "../utils/transitions.js";
import { STYLE_PRESETS } from "../config/stylePresets.js";
import { voiceIsInVideo } from "../utils/lipSyncState.js";
import useAmbassador from "../hooks/useAmbassador.js";
import { ambassadorFeatures, AMBASSADOR_RATIOS } from "../utils/ambassador.js";
import { trimStartActions, trimEndBy } from "../utils/clipTiming.js";
import { clipBackground } from "../utils/clipBackground.js";
import { newGestureId, createGestureTracker } from "../utils/historyStack.js";
import { rulerDrag, secondsAtX } from "../utils/rulerGesture.js";
import { duckPoints, voiceSpans, DUCK_LEVELS } from "../utils/musicDuck.js";

// The clip-volume slider: one drag = one undo step.
const volumeSliderGesture = createGestureTracker();
import TipWrap from "./TipWrap.js";

// ─── constants ────────────────────────────────────────────────────────────────
const TRACK_H       = 48;   // px per track row
const HEADER_W      = 116;  // px for track label column
const RULER_H       = 28;   // px for time ruler
const MIN_ZOOM      = 20;   // px per second (zoomed out)
const MAX_ZOOM      = 400;  // px per second (zoomed in)
const DEFAULT_ZOOM  = 80;
const SNAP_PX       = 8;    // snap threshold in pixels

const TRACK_ORDER = ["video", "broll", "fx", "voiceover", "music", "sfx"];

// rAF-throttled drag-scrub helper -- caps onScrub calls to at most once per
// animation frame regardless of how fast mousemove actually fires (some
// trackpads and high-poll-rate mice fire well past 60/sec). Before this,
// nothing throttled the ruler/track drag handlers at all -- in fact
// dragging the ruler or a track background didn't call onScrub on every
// move to begin with (see handleMouseDown/onTrackClick below, both fixed
// alongside this to actually scrub continuously during a drag instead of
// only jumping once on mouseup). Once real per-move scrubbing was wired
// up, an unthrottled version visibly lagged and stuttered on real footage
// -- every raw mousemove was dispatching a SEEK and forcing a video
// currentTime seek, faster than the browser's decoder could keep up with,
// which is exactly the "delays and glitches" this was built to fix.
// Returns { onMove, stop } -- call onMove(time) on every raw mousemove,
// call stop() on mouseup/drag-end to cancel any pending frame.
function createRafScrubber(onScrub) {
  let pending = null;
  let rafId = null;
  function flush() {
    rafId = null;
    if (pending !== null) {
      const t = pending;
      pending = null;
      onScrub(t);
    }
  }
  return {
    onMove(time) {
      pending = time;
      if (rafId === null) rafId = requestAnimationFrame(flush);
    },
    stop() {
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      pending = null;
    },
  };
}

const TRACK_META = {
  // `icon` (a text glyph) is kept only for the <option> dropdown at line
  // ~1646, which can't render markup -- the real track-header rendering
  // uses TRACK_ICON_SVG below instead (see that const's own comment).
  video:     { label: "Video",  color: "#7c3aed", dimColor: "rgba(124,58,237,0.18)", icon: "▶" },
  broll:     { label: "B-Roll", color: "#3b82f6", dimColor: "rgba(59,130,246,0.18)", icon: "◈" },
  fx:        { label: "FX",     color: "#ec4899", dimColor: "rgba(236,72,153,0.18)", icon: "✦" },
  voiceover: { label: "Voice",  color: "#22c55e", dimColor: "rgba(34,197,94,0.18)",  icon: "♪" },
  music:     { label: "Music",  color: "#8b5cf6", dimColor: "rgba(139,92,246,0.18)", icon: "♫" },
  sfx:       { label: "SFX",    color: "#f59e0b", dimColor: "rgba(245,158,11,0.18)", icon: "◉" },
};

// Raw Unicode glyphs (▶ ◈ ✦ ♪ ♫ ◉) as the actual track-header icons were
// flagged in a real UX audit (2026-08-27) as the single most visible
// "doesn't look like a professional video tool" signal in the whole app --
// different weights/styles, some read as math symbols rather than
// intentional iconography. Same thin-stroke visual language as
// EditorV2.jsx's EDITOR_ICONS (left sidebar rail) for consistency across
// the app, though not literally shared code -- that map is local to
// EditorV2.jsx and this is a different, smaller icon set (track headers
// only need 6, not the sidebar's 12).
const TRACK_ICON_SVG = {
  video: <svg viewBox="0 0 24 24" width={12} height={12} fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M7 5l12 7-12 7V5z"/></svg>,
  broll: <svg viewBox="0 0 24 24" width={12} height={12} fill="none" stroke="currentColor" strokeWidth={1.8}><rect x="2" y="6" width="14" height="12" rx="1.5"/><path d="M16 10.5 21.5 7v10L16 13.5"/></svg>,
  fx: <svg viewBox="0 0 24 24" width={12} height={12} fill="none" stroke="currentColor" strokeWidth={1.8}><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3z"/></svg>,
  voiceover: <svg viewBox="0 0 24 24" width={12} height={12} fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg>,
  music: <svg viewBox="0 0 24 24" width={12} height={12} fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>,
  sfx: <svg viewBox="0 0 24 24" width={12} height={12} fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>,
};

// Returns display meta for any track — built-in or dynamic (stem).
function trackMeta(track) {
  if (TRACK_META[track.key]) return TRACK_META[track.key];
  const color = track.color || "#8b5cf6";
  return {
    label:    track.label || track.key,
    icon:     track.icon  || "♪",
    color,
    dimColor: color + "2e",
  };
}

// Colors keyed by canonical catalog type (see src/utils/transitions.js).
// Legacy keys (slideLeft, zoomOut, spin, push, flash, hyphenated
// variants) are gone -- normalizeTransition() resolves those to a
// canonical type before this map is ever consulted, so only the 12
// current catalog keys are needed here.
const TRANSITION_PIP = {
  fade:      "#4dd0ff",
  dissolve:  "#a78bfa",
  slide:     "#34d399",
  wipe:      "#60a5fa",
  zoom:      "#f87171",
  blur:      "#06b6d4",
  circle:    "#a855f7",
  fadeblack: "#64748b",
  fadewhite: "#e2e8f0",
  pixelize:  "#f97316",
  radial:    "#fbbf24",
  whippan:   "#fb7185",
};

// ─── helpers ──────────────────────────────────────────────────────────────────
function fmtTime(s) {
  const t = Math.max(0, Number(s) || 0);
  const m = Math.floor(t / 60);
  const ss = String(Math.floor(t % 60)).padStart(2, "0");
  const ds = String(Math.floor((t % 1) * 10));
  return `${m}:${ss}.${ds}`;
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// Timecode readout — isolated leaf so it can tick at 60fps during playback
// (via usePlayheadTicker) without forcing all of SequencerPanel to re-render.
function SequencerTimecodeBase({ livePlayheadRef, isPlaying, checkpointPlayhead, totalSec, isOpal }) {
  const playhead = usePlayheadTicker(livePlayheadRef, isPlaying, checkpointPlayhead);
  return (
    <span style={{ fontSize: 10.5, fontFamily: "monospace", color: isOpal ? "#06121b" : "#4dd0ff", letterSpacing: "0.04em" }}>
      {fmtTime(playhead)} / {fmtTime(totalSec)}
    </span>
  );
}
const SequencerTimecode = memo(SequencerTimecodeBase);

// Playhead line spanning all tracks — isolated leaf, same reasoning as
// RulerPlayheadNeedle and SequencerTimecode above.
function TrackAreaPlayheadLineBase({ livePlayheadRef, isPlaying, checkpointPlayhead, zoom }) {
  const playhead = usePlayheadTicker(livePlayheadRef, isPlaying, checkpointPlayhead);
  return (
    <div style={{
      position: "absolute",
      left: playhead * zoom,
      top: RULER_H, bottom: 0,
      width: 1,
      background: "#4dd0ff",
      opacity: 0.85,
      pointerEvents: "none",
      zIndex: 10,
    }}/>
  );
}
const TrackAreaPlayheadLine = memo(TrackAreaPlayheadLineBase);

function useRAF(callback, active) {
  const cbRef = useRef(callback);
  cbRef.current = callback;
  const rafRef = useRef(null);
  useEffect(() => {
    if (!active) { cancelAnimationFrame(rafRef.current); return; }
    let last = performance.now();
    function tick(now) {
      cbRef.current((now - last) / 1000);
      last = now;
      rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [active]);
}

// Live playhead needle for the Ruler — isolated into its own tiny memoized
// leaf so it can tick at 60fps during playback (via usePlayheadTicker)
// without forcing Ruler (and everything above it) to re-render every frame.
// Same pattern as SafeZoneOverlay's isolation from PreviewCanvas.
function RulerPlayheadNeedleBase({ zoom, livePlayheadRef, isPlaying, checkpointPlayhead }) {
  const playhead = usePlayheadTicker(livePlayheadRef, isPlaying, checkpointPlayhead);
  const playheadPx = playhead * zoom;
  if (playheadPx < 0) return null;
  return (
    <div style={{
      position: "absolute", top: 0, left: playheadPx, bottom: 0,
      width: 1, background: "#4dd0ff", pointerEvents: "none",
    }}>
      <div style={{
        position: "absolute", top: 0, left: -4, width: 9, height: 9,
        background: "#4dd0ff", clipPath: "polygon(50% 0%,100% 100%,0% 100%)",
      }}/>
    </div>
  );
}
const RulerPlayheadNeedle = memo(RulerPlayheadNeedleBase);

// ─── Ruler ────────────────────────────────────────────────────────────────────
// Memoized: Ruler's own props (zoom/scrollLeft/totalSec/loop state) only
// change on real user actions, not on every playback tick, now that the
// live playhead position is isolated into RulerPlayheadNeedle above.
function RulerBase({ zoom, scrollLeft, totalSec, onScrub, livePlayheadRef, isPlaying, checkpointPlayhead,
                 loopEnabled, loopIn, loopOut, onLoopChange }) {
  const ref = useRef(null);

  const ticks = useMemo(() => {
    const pxPerSec = zoom;
    const intervals = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60];
    const interval = intervals.find(i => i * pxPerSec >= 80) || 60;
    const count = Math.ceil((totalSec + interval) / interval);
    const result = [];
    for (let i = 0; i <= count; i++) {
      const t = i * interval;
      const x = t * pxPerSec;
      const major = i % 2 === 0 || interval >= 1;
      result.push({ t, x, major, label: interval >= 1 ? fmtTime(t) : `${(t % 60).toFixed(1)}` });
    }
    return result;
  }, [zoom, totalSec]);

  // Read canvas-relative time from a clientX, using live DOM scrollLeft.
  function getCanvasSec(clientX) {
    const sc   = ref.current?.closest('[data-sequencer-scroll]');
    const rect = (sc ?? ref.current)?.getBoundingClientRect();
    const sl   = sc ? sc.scrollLeft : 0;
    return secondsAtX({ clientX, left: rect?.left ?? 0, scrollLeft: sl, zoom, totalSec });
  }

  function handleMouseDown(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    const clickSec = getCanvasSec(e.clientX);
    const startX   = e.clientX;
    const HANDLE_TOL_SEC = 8 / zoom; // 8px converted to seconds

    const regionExists = loopEnabled && loopOut !== null && loopOut > loopIn;

    // ── Handle drag: grab loopIn edge ──
    if (regionExists && Math.abs(clickSec - loopIn) * zoom <= 8) {
      const scrubber = createRafScrubber(onScrub);
      function onMoveIn(ev) {
        const t = Math.min(getCanvasSec(ev.clientX), loopOut - 0.1);
        onLoopChange(t, loopOut);
        scrubber.onMove(t);
      }
      function onUpIn() {
        window.removeEventListener("mousemove", onMoveIn);
        window.removeEventListener("mouseup", onUpIn);
        scrubber.stop();
      }
      window.addEventListener("mousemove", onMoveIn);
      window.addEventListener("mouseup", onUpIn);
      return;
    }

    // ── Handle drag: grab loopOut edge ──
    if (regionExists && Math.abs(clickSec - loopOut) * zoom <= 8) {
      const scrubber = createRafScrubber(onScrub);
      function onMoveOut(ev) {
        const t = Math.max(getCanvasSec(ev.clientX), loopIn + 0.1);
        onLoopChange(loopIn, t);
        scrubber.onMove(t);
      }
      function onUpOut() {
        window.removeEventListener("mousemove", onMoveOut);
        window.removeEventListener("mouseup", onUpOut);
        scrubber.stop();
      }
      window.addEventListener("mousemove", onMoveOut);
      window.addEventListener("mouseup", onUpOut);
      return;
    }

    // ── Click/drag inside existing region → scrub only, never reset region ──
    // Previously this comment described the intent but the code never
    // actually implemented it -- onMoveInside only tracked whether a drag
    // happened at all, and onScrub only fired on mouseup if it DIDN'T move
    // (i.e. only a plain click worked; dragging inside the region did
    // nothing until release). Now genuinely scrubs on every frame of the
    // drag, matching what the comment always said should happen.
    if (regionExists && clickSec >= loopIn && clickSec <= loopOut) {
      const scrubber = createRafScrubber(onScrub);
      onScrub(clickSec);
      function onMoveInside(ev) { scrubber.onMove(getCanvasSec(ev.clientX)); }
      function onUpInside() {
        window.removeEventListener("mousemove", onMoveInside);
        window.removeEventListener("mouseup", onUpInside);
        scrubber.stop();
      }
      window.addEventListener("mousemove", onMoveInside);
      window.addEventListener("mouseup", onUpInside);
      return;
    }

    // ── Outside region (or no region): rubber-band new region or click-to-scrub ──
    // Scrubs live on every frame of the drag (previously only the
    // loop-region rubber-band updated during the drag itself; the preview
    // never moved until mouseup, and even then only if you HADN'T moved).
    const startSec = clickSec;
    const shiftKey = e.shiftKey; // only Shift+drag sets a loop region (utils/rulerGesture.js)
    const scrubber = createRafScrubber(onScrub);
    onScrub(startSec);
    function onMove(ev) {
      const { scrubTo, loop } = rulerDrag({ startSec, endSec: getCanvasSec(ev.clientX), movedPx: ev.clientX - startX, shiftKey });
      scrubber.onMove(scrubTo);
      if (loop) onLoopChange(loop[0], loop[1] > loop[0] ? loop[1] : loop[0] + 0.5);
    }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      scrubber.stop();
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  const hasLoop    = loopEnabled && loopOut !== null && loopOut > loopIn;
  const loopInPx   = loopIn  * zoom;
  const loopOutPx  = (loopOut ?? 0) * zoom;

  return (
    <div ref={ref} onMouseDown={handleMouseDown} style={{
      position: "sticky", top: 0, zIndex: 10,
      height: RULER_H, overflow: "hidden", cursor: "col-resize",
      borderBottom: "0.5px solid var(--st-edge, rgba(255,255,255,0.1))", userSelect: "none", flexShrink: 0,
      background: "var(--panel-bg)",
    }}>
      <svg width="100%" height={RULER_H} style={{ display: "block", overflow: "visible" }}>
        {/* Loop region shaded band */}
        {hasLoop && (
          <rect x={loopInPx} y={0} width={loopOutPx - loopInPx} height={RULER_H}
            fill="rgba(77,208,255,0.18)" />
        )}
        {ticks.map(({ t, x, major, label }) => (
          <g key={t} transform={`translate(${x},0)`}>
            <line x1={0} y1={major ? 0 : RULER_H * 0.5} x2={0} y2={RULER_H}
              stroke="var(--onyx-text-mute)" strokeWidth={0.5}/>
            {major && (
              <text x={3} y={RULER_H - 8} fill="var(--onyx-text-dim)"
                fontSize={10} fontFamily="monospace">{label}</text>
            )}
          </g>
        ))}
        {/* Loop in/out edge markers */}
        {hasLoop && (
          <>
            <line x1={loopInPx}  y1={0} x2={loopInPx}  y2={RULER_H} stroke="#4dd0ff" strokeWidth={1.5}/>
            <polygon points={`${loopInPx},0 ${loopInPx + 7},0 ${loopInPx},7`}   fill="#4dd0ff"/>
            <line x1={loopOutPx} y1={0} x2={loopOutPx} y2={RULER_H} stroke="#4dd0ff" strokeWidth={1.5}/>
            <polygon points={`${loopOutPx},0 ${loopOutPx - 7},0 ${loopOutPx},7`} fill="#4dd0ff"/>
          </>
        )}
      </svg>
      {/* Playhead needle on ruler — isolated leaf, ticks at 60fps independently */}
      <RulerPlayheadNeedle
        zoom={zoom}
        livePlayheadRef={livePlayheadRef}
        isPlaying={isPlaying}
        checkpointPlayhead={checkpointPlayhead}
      />
    </div>
  );
}
const Ruler = memo(RulerBase);

// ─── Transition duration handle ───────────────────────────────────────────────
// Also doubles as a drop target for applying a transition from the
// Transitions panel -- previously only the clip body itself accepted that
// drop, but this divider marker between two clips is the more intuitive
// target for "apply a transition here" (confirmed live 2026-08-19: a real
// test session dropped on the divider first and got no response). Applies
// to the outgoing clip's transitionToNext, same as dropping on the clip.
function TransitionHandle({ x, color, transitionType, duration, onDurationChange, dispatch, updateScene, clipId, sceneId, onOpenTransitionPanel }) {
  const [dragging, setDragging] = useState(false);
  const [hover, setHover]       = useState(false);
  const startRef = useRef(null);
  // Normalized for display so a legacy pre-v2 value (e.g. "spin") shows its
  // current real label ("Circle") in the tooltip, matching what the sidebar
  // panel will show when clicked -- the raw stored value stays untouched.
  const displayLabel = TRANSITION_CATALOG[normalizeTransition(transitionType).type]?.label || transitionType;

  function onMouseDown(e) {
    e.stopPropagation();
    e.preventDefault();
    setDragging(true);
    startRef.current = { clientX: e.clientX, duration };

    function onMove(ev) {
      const dx = ev.clientX - startRef.current.clientX;
      const newDur = Math.round(Math.max(0.1, Math.min(2.0, startRef.current.duration + dx * 0.01)) * 10) / 10;
      onDurationChange(newDur);
    }
    function onUp() {
      setDragging(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  return (
    <div
      onMouseDown={onMouseDown}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onClick={(e) => { e.stopPropagation(); onOpenTransitionPanel?.(sceneId); }}
      title={`${displayLabel} · ${duration}s — drag to adjust, click to edit`}
      style={{
        position: "absolute",
        // Widened well past the 10px visual marker so the click target
        // near the cut point is easy to hit -- the marker itself stays
        // visually thin, only the interactive hit area is bigger. Top half
        // of the track only: full height, it sat over both clips' trim
        // handles at the cut, so the end of any clip followed by another
        // clip (and the start of the next) could not be trimmed.
        left: x - 14,
        top: 0, height: "50%",
        width: 28,
        cursor: "pointer",
        zIndex: 10,
        display: "flex", alignItems: "center", justifyContent: "center",
        background: "transparent",
      }}
    >
      <div style={{
        // Drawn over the whole track height as before; only the hit area
        // above is half height, so the line ignores the pointer.
        position: "absolute", top: "30%", left: "50%", transform: "translateX(-50%)",
        pointerEvents: "none",
        width: dragging ? 4 : hover ? 3 : 2,
        height: "140%",
        background: color,
        borderRadius: 2,
        boxShadow: `0 0 ${hover || dragging ? 6 : 3}px ${color}`,
        transition: "width 0.1s, box-shadow 0.1s",
      }}/>
      {(hover || dragging) && (
        <div style={{
          position: "absolute", bottom: "105%", left: "50%", transform: "translateX(-50%)",
          background: "var(--onyx-inset)", border: `1px solid ${color}55`,
          borderRadius: 4, padding: "2px 6px",
          fontSize: 9, color, whiteSpace: "nowrap", pointerEvents: "none",
        }}>
          {displayLabel} {duration}s
        </div>
      )}
    </div>
  );
}

// ─── Volume envelope overlay (audio clips) ────────────────────────────────────
// SVG overlay on top of the waveform. Outer <svg> has pointerEvents:"none" so it
// never blocks clip drag/select; only the line and handles opt back in.
//
// Stored point value `v` (0-100) is always "% of this track's ceiling" — that
// part of the data model and the render-pipeline math are untouched by this
// component. Only the *visual* y-axis is recalibrated here to show true
// absolute volume (0% = silence, 100% = the loudest any clip could ever be),
// so the displayed height actually means what it looks like it means. The
// axis's reference max is `Math.max(1, ceilingFraction)`: normally that's
// "true 100%", but for tracks whose ceiling multiplier pushes past 1 (e.g.
// the voiceover boost) the axis stretches to the clip's own reachable max so
// the baseline never renders above the top of the chart.
const HANDLE_R = 4;       // visible dot radius
const HANDLE_HIT_R = 11;  // invisible grab radius — ~2.7x the visible dot (item 5)
const ENVELOPE_HINT_SEEN_KEY = "onyx_envelope_hint_seen"; // per-browser, not per-account — fine for a low-stakes one-time hint

function VolumeEnvelope({ clip, w, dispatch, trackKey, trackVolume }) {
  const H = 28;
  const PAD = 2;
  const [lineHovered, setLineHovered] = useState(false);
  const [hoveredHandle, setHoveredHandle] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [hintPos, setHintPos] = useState({ x: 0, y: 0 });
  const clipDuration = clip.trimEnd - clip.trimStart;
  if (!(clipDuration > 0)) return null;

  const ceilingMultiplier = AUDIO_CEILING_MULTIPLIERS[trackKey] ?? 1;
  const ceilingFraction = (Number(trackVolume ?? 100) / 100) * ceilingMultiplier;
  const axisMax = Math.max(1, ceilingFraction);

  // v (0-100, % of ceiling) <-> absolute fraction of axisMax, for display only.
  function valueToY(v) {
    const absoluteFrac = (clamp(v, 0, 100) / 100) * ceilingFraction;
    return PAD + (1 - absoluteFrac / axisMax) * (H - 2 * PAD);
  }
  function yToValue(y) {
    if (ceilingFraction <= 0) return 0; // track muted/zeroed — nothing is reachable anyway
    const absoluteFrac = (1 - (y - PAD) / (H - 2 * PAD)) * axisMax;
    return clamp((absoluteFrac / ceilingFraction) * 100, 0, 100);
  }

  const points = clip.volumePoints || [];
  const sorted = points.length ? [...points].sort((a, b) => a.t - b.t) : [];

  const toXY = (p) => ({
    x: clamp((p.t / clipDuration) * w, 0, w),
    y: valueToY(p.v),
  });

  const handles = sorted.map(toXY);
  // Baseline (no points yet): flat line at the track's current ceiling — always
  // solid and prominent, never an empty/dashed placeholder (item 1 + item 2).
  const baselineY = valueToY(100);
  const lineXY = sorted.length >= 2
    ? handles
    : sorted.length === 1
      ? [{ x: 0, y: handles[0].y }, { x: w, y: handles[0].y }]
      : [{ x: 0, y: baselineY }, { x: w, y: baselineY }];
  const polylineStr = lineXY.map(p => `${p.x},${p.y}`).join(" ");

  function commit(nextPoints, gesture) {
    dispatch({ type: "SET_VOLUME_POINTS", clipId: clip.id, points: nextPoints, gesture });
  }

  // Double-click the line itself (not a handle) → insert a point at the
  // current interpolated value, so there's no visual jump (confirmed UX
  // decision). Was a single mousedown -- a hair-trigger on a thin 4px hit
  // target that fired the moment a plain click-drag (meant to move the
  // clip) happened to land near the line, and made the line itself too
  // easy to hit by accident while too imprecise to hit on purpose.
  // Double-click is a deliberate, unambiguous gesture, so the hit area can
  // also be widened (10px vs the old 4px) without reintroducing that risk.
  // evalVolumeEnvelope already operates in stored-v space (% of ceiling), so
  // this needs no change for the new axis — only where it's drawn changed.
  function onLineDoubleClick(e) {
    e.stopPropagation();
    const rect = e.currentTarget.closest('[data-clip-envelope]').getBoundingClientRect();
    const x = clamp(e.clientX - rect.left, 0, w);
    const t = (x / w) * clipDuration;
    const v = evalVolumeEnvelope(sorted.length >= 1 ? sorted : null, t);
    commit([...sorted, { t, v }].sort((a, b) => a.t - b.t));
  }

  // Drag a handle: horizontal = time (clamped between neighbors), vertical = value.
  // y is clamped to the full [0,H] track height (not [PAD,H-PAD]) so the very
  // bottom (true 0%/silence) and very top (100%/full ceiling) pixels are both
  // reachable — confirmed no floor/ceiling clamp keeps this from hitting 0 or 100.
  function onHandleMouseDown(e, idx) {
    e.stopPropagation();
    e.preventDefault();
    const svgEl = e.currentTarget.closest('[data-clip-envelope]');
    const minT = idx > 0 ? sorted[idx - 1].t + 0.01 : 0;
    const maxT = idx < sorted.length - 1 ? sorted[idx + 1].t - 0.01 : clipDuration;
    const gesture = newGestureId(); // dragging a point is one undo step
    setDragging(true);

    function onMove(ev) {
      ev.preventDefault(); // stop native text/image drag-selection from hijacking fast pointer moves
      const rect = svgEl.getBoundingClientRect();
      const x = clamp(ev.clientX - rect.left, 0, w);
      const y = clamp(ev.clientY - rect.top, 0, H);
      const t = clamp((x / w) * clipDuration, minT, Math.max(minT, maxT));
      const v = yToValue(y);
      const next = sorted.map((p, i) => (i === idx ? { t, v } : p));
      commit(next, gesture);
    }
    function onUp() {
      setDragging(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function onHandleDoubleClick(e, idx) {
    e.stopPropagation();
    commit(sorted.filter((_, i) => i !== idx));
  }

  // First-ever hover over an envelope, this browser: surface a one-time hint,
  // then never again (item 6) — purely a discoverability nudge, not a modal.
  function showHintIfFirstTime(e) {
    if (localStorage.getItem(ENVELOPE_HINT_SEEN_KEY)) return;
    const rect = e.currentTarget.closest('[data-clip-envelope]').getBoundingClientRect();
    setHintPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    setShowHint(true);
    localStorage.setItem(ENVELOPE_HINT_SEEN_KEY, "1");
    setTimeout(() => setShowHint(false), 3000);
  }

  const cursor = dragging ? "grabbing" : "grab";

  return (
    <svg data-clip-envelope="1" width={w} height={H}
      style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", overflow: "visible" }}>
      {/* Invisible hit-area around the visible 1.5px stroke, sized for a
          double-click gesture (see onLineDoubleClick above) rather than the
          old hair-trigger single-click, so it can be comfortably wide (10px)
          without stealing plain click-drags meant to move the clip. */}
      <polyline points={polylineStr} fill="none" stroke="rgba(0,0,0,0.01)" strokeWidth={10}
        data-volume-line="1" style={{ pointerEvents: "all", cursor: "copy" }}
        onDoubleClick={onLineDoubleClick}
        onMouseEnter={e => { setLineHovered(true); showHintIfFirstTime(e); }}
        onMouseLeave={() => setLineHovered(false)}/>
      <polyline points={polylineStr} fill="none" stroke="#4dd0ff"
        strokeWidth={lineHovered ? 2 : 1.3} opacity={lineHovered ? 1 : 0.85}
        style={{ pointerEvents: "none", transition: "stroke-width 0.1s, opacity 0.1s" }}/>
      {handles.map((p, idx) => (
        <g key={idx}>
          {/* hover halo — signals "grabbable point" before the user commits to a click */}
          {hoveredHandle === idx && (
            <circle cx={p.x} cy={p.y} r={7} fill="none" stroke="#4dd0ff" strokeWidth={1.5} opacity={0.5}/>
          )}
          {/* invisible, oversized hit-target — ~2.7x the visible dot (item 5) */}
          <circle cx={p.x} cy={p.y} r={HANDLE_HIT_R} fill="rgba(0,0,0,0.01)"
            data-volume-handle="1" style={{ pointerEvents: "all", cursor }}
            onMouseDown={e => onHandleMouseDown(e, idx)}
            onDoubleClick={e => onHandleDoubleClick(e, idx)}
            onMouseEnter={e => { setHoveredHandle(idx); showHintIfFirstTime(e); }}
            onMouseLeave={() => setHoveredHandle(null)}/>
          <circle cx={p.x} cy={p.y} r={HANDLE_R} fill="#4dd0ff" stroke="#06121b" strokeWidth={1}
            style={{ pointerEvents: "none" }}/>
        </g>
      ))}
      {showHint && (
        <foreignObject x={clamp(hintPos.x - 60, 0, Math.max(0, w - 150))} y={-34} width={150} height={30}
          style={{ pointerEvents: "none" }}>
          <div style={{
            background: "rgba(6,18,27,0.95)", border: "1px solid rgba(77,208,255,0.4)",
            borderRadius: 4, padding: "3px 6px", fontSize: 9, color: "#4dd0ff",
            lineHeight: 1.3, fontFamily: "inherit", whiteSpace: "nowrap",
          }}>
            Double-click to add a point · drag up/down
          </div>
        </foreignObject>
      )}
    </svg>
  );
}

// ─── Clip block ───────────────────────────────────────────────────────────────
function ClipBlock({ clip, zoom, selected, onSelect, onTrimStart, onTrimEnd, onDragMove,
                     trackColor, trackDimColor, trackKey, trackVolume, timelineRef, onDeleteScene, dispatch,
                     onContextMenu, transitionToNext, updateScene, onOpenTransitionPanel, voiceInVideo = false }) {
  const x     = clip.startTime * zoom;
  const w     = Math.max(4, (clip.trimEnd - clip.trimStart) * zoom);
  const isAudio = clip.type === "audio";
  const pipColor = transitionToNext && transitionToNext !== "cut" ? TRANSITION_PIP[transitionToNext] : null;

  function onMouseDownBody(e) {
    if (e.target.dataset.trim || e.target.dataset.volumeHandle || e.target.dataset.volumeLine) return;
    e.stopPropagation();
    onSelect(clip.id);
    onDragMove(e, clip);
  }

  return (
    <div
      onMouseDown={onMouseDownBody}
      onContextMenu={onContextMenu}
      title={voiceInVideo ? "Voice is in the video: this scene is lip-synced, so this voiceover isn't played separately in the preview or the export." : undefined}
      style={{
        position: "absolute",
        left: x, width: w, top: 3, bottom: 3,
        borderRadius: 5,
        // Lip-synced scene's voiceover: kept on the track (the scene still
        // owns it, and changing it re-syncs), but silent -- shown dimmed.
        opacity: voiceInVideo ? 0.45 : 1,
        background: clipBackground({ thumbnail: clip.thumbnail, isAudio, selected, trackColor, trackDimColor, trackKey }),
        border: selected
          ? `2px solid var(--st-acc, ${trackColor})`
          : `0.5px solid ${trackColor}55`,
        cursor: "grab",
        overflow: "hidden",
        display: "flex", alignItems: "center",
        userSelect: "none",
        boxShadow: selected ? `0 0 0 1px ${trackColor}44, 0 2px 8px rgba(0,0,0,0.4)` : "none",
        transition: "border-color 0.1s, background 0.1s",
      }}
    >
      {/* Trim handle — left */}
      <div data-trim="start" onMouseDown={e => { e.stopPropagation(); onTrimStart(e, clip); }}
        style={{
          position: "absolute", left: 0, top: 0, bottom: 0, width: 7,
          cursor: "ew-resize", background: `${trackColor}88`,
          borderRadius: "5px 0 0 5px", flexShrink: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
        <div style={{ width: 1, height: 10, background: "rgba(255,255,255,0.5)", borderRadius: 1 }}/>
      </div>

      {/* Content */}
      <div style={{
        flex: 1, minWidth: 0, padding: "0 10px 0 10px",
        display: "flex", alignItems: "center", gap: 4, overflow: "hidden",
      }}>
        {w > 50 && (
          <span style={{
            fontSize: 9.5, fontWeight: 700,
            color: clip.thumbnail && !isAudio ? "#fff" : "var(--st-clip-text, #fff)",
            background: clip.thumbnail && !isAudio ? "rgba(5,6,12,0.72)" : "transparent",
            padding: clip.thumbnail && !isAudio ? "1px 6px" : 0, borderRadius: 6, position: "relative",
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            letterSpacing: "0.02em",
          }}>
            {voiceInVideo ? "Voice is in the video" : (clip.label || clip.narration?.slice(0, 20) || "Clip")}
          </span>
        )}
        {isAudio && w > 80 && (
          <svg width={Math.max(0, w - 28)} height={28} viewBox={`0 0 ${w - 28} 28`}
            style={{ position: "absolute", left: 10, opacity: 0.3, pointerEvents: "none" }}>
            {Array.from({ length: Math.floor((w - 28) / 3) }).map((_, i) => {
              const h = Math.max(1, 4 + Math.sin(i * 0.7 + clip.id.charCodeAt(2)) * 8 + Math.random() * 6);
              return <rect key={i} x={i * 3} y={(28 - h) / 2} width={2} height={h}
                fill={trackColor} rx={1}/>;
            })}
          </svg>
        )}
        {isAudio && w > 24 && (
          <div style={{ position: "absolute", left: 4, top: 0, width: Math.max(0, w - 8), height: 28 }}>
            <VolumeEnvelope clip={clip} w={Math.max(0, w - 8)} dispatch={dispatch}
              trackKey={trackKey} trackVolume={trackVolume}/>
          </div>
        )}
      </div>

      {/* Trim handle — right */}
      <div data-trim="end" onMouseDown={e => { e.stopPropagation(); onTrimEnd(e, clip); }}
        style={{
          position: "absolute", right: 0, top: 0, bottom: 0, width: 7,
          cursor: "ew-resize", background: `${trackColor}88`,
          borderRadius: "0 5px 5px 0", flexShrink: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
        <div style={{ width: 1, height: 10, background: "rgba(255,255,255,0.5)", borderRadius: 1 }}/>
      </div>

      {/* Muted badge */}
      {clip.muted && (
        <div style={{
          position: "absolute", top: 3, right: 10,
          fontSize: 8, color: "rgba(255,100,100,0.9)",
          background: "rgba(0,0,0,0.5)", borderRadius: 3, padding: "1px 4px",
        }}>MUTE</div>
      )}

      {/* Transition pip — right edge, shown when a non-cut transition is set */}
      {pipColor && (
        <div
          onClick={(e) => { e.stopPropagation(); onOpenTransitionPanel?.(clip.sceneId); }}
          title="Edit transition"
          style={{
            position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)",
            width: 14, height: 14, borderRadius: "50%",
            display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer", zIndex: 5,
          }}
        >
          <div style={{
            width: 6, height: 6, borderRadius: "50%",
            background: pipColor, boxShadow: `0 0 4px ${pipColor}`,
            pointerEvents: "none",
          }}/>
        </div>
      )}

    </div>
  );
}

// ─── Track row ────────────────────────────────────────────────────────────────
// Memoized (see const TrackRow = memo(...) below): TrackRow never reads
// playhead at all, so it only needs to re-render when its own props
// (track/zoom/selection/etc.) genuinely change -- previously it re-rendered
// 60x/sec purely as collateral damage from its unmemoized parent
// (SequencerPanel) re-rendering on every playback tick.
function TrackRowBase({ track, zoom, scrollLeft, selected, totalWidth, onSelect,
                    onScrub, onDrop, dispatch, snapEnabled, snapTgts, onDeleteScene,
                    scenes, setCtxMenu, updateScene, setActiveScene, onOpenTransitionPanel, videoTrack }) {
  const meta = trackMeta(track);
  const trackRef = useRef(null);
  const [rejectFlash, setRejectFlash] = useState(false);
  const rejectTimerRef = useRef(null);

  function flashReject() {
    setRejectFlash(true);
    clearTimeout(rejectTimerRef.current);
    rejectTimerRef.current = setTimeout(() => setRejectFlash(false), 350);
  }
  useEffect(() => () => clearTimeout(rejectTimerRef.current), []);

  // ── drag-move clip ──────────────────────────────────────────────────────────
  const onDragMove = useCallback((e, clip) => {
    e.preventDefault();
    const startX    = e.clientX;
    const startTime = clip.startTime;
    const gesture   = newGestureId(); // the whole drag is one undo step

    function onMove(ev) {
      const dx       = ev.clientX - startX;
      const dSec     = dx / zoom;
      let newStart   = Math.max(0, startTime + dSec);
      if (snapEnabled) {
        const dur      = clip.trimEnd - clip.trimStart;
        const thresh   = SNAP_PX / zoom;
        const snapL    = nearestSnap(newStart, snapTgts, thresh);
        const snapR    = nearestSnap(newStart + dur, snapTgts, thresh);
        const distL    = snapL !== null ? Math.abs(newStart - snapL) : Infinity;
        const distR    = snapR !== null ? Math.abs(newStart + dur - snapR) : Infinity;
        if (distL <= distR && snapL !== null) newStart = snapL;
        else if (snapR !== null)              newStart = Math.max(0, snapR - dur);
      }
      dispatch({ type: "MOVE_CLIP", clipId: clip.id, startTime: newStart, gesture });
    }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [zoom, snapEnabled, snapTgts, dispatch]);

  // ── trim start ─────────────────────────────────────────────────────────────
  const onTrimStart = useCallback((e, clip) => {
    e.preventDefault();
    const startX     = e.clientX;
    const gesture    = newGestureId(); // the whole trim is one undo step
    // a voice's start stays inside its scene, so its head trim stops there too
    const bounds     = track.key === "voiceover" ? voiceStartBounds(videoTrack?.clips, clip.sceneId) : null;

    function onMove(ev) {
      const dSec = (ev.clientX - startX) / zoom;
      // utils/clipTiming.js trimStartActions: the trim (and, off the video track, the move with the head)
      for (const action of trimStartActions(clip, dSec, gesture, bounds)) dispatch(action);
    }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [zoom, dispatch, videoTrack, track.key]);

  // ── trim end ───────────────────────────────────────────────────────────────
  const onTrimEnd = useCallback((e, clip) => {
    e.preventDefault();
    const startX    = e.clientX;
    const gesture   = newGestureId(); // the whole trim is one undo step

    function onMove(ev) {
      const dx       = ev.clientX - startX;
      const dSec     = dx / zoom;
      const { trimStart, trimEnd } = trimEndBy(clip, dSec);
      dispatch({ type: "TRIM_CLIP", clipId: clip.id, trimStart, trimEnd, gesture });
    }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [zoom, dispatch]);

  // ── drop target ────────────────────────────────────────────────────────────
  function onDragOver(e) {
    e.preventDefault();
    // window.__onyxDraggedMedia is set by the drag source on dragstart — native
    // dataTransfer.getData() isn't readable during dragover, only at drop time.
    const dragged = window.__onyxDraggedMedia;
    const allowed = dragged ? isDropAllowed(track.key, dragged) : true;
    e.dataTransfer.dropEffect = allowed ? "copy" : "none";
  }

  function handleDrop(e) {
    e.preventDefault();
    window.__onyxDraggedMedia = null;
    if (!trackRef.current) return;
    const raw = e.dataTransfer.getData("application/onyx-media");
    if (!raw) return;
    try {
      const media = JSON.parse(raw);
      if (!isDropAllowed(track.key, media)) {
        flashReject();
        return;
      }
      const rect  = trackRef.current.getBoundingClientRect();
      // rect.left already reflects the row's current scroll position (it scrolls
      // natively with the container) — do not add scrollLeft again on top.
      const x     = e.clientX - rect.left;
      const cursorTime = Math.max(0, x / zoom);
      let time    = cursorTime;
      const dur   = Number(media.duration) || 5;
      if (snapEnabled) {
        const thresh = SNAP_PX / zoom;
        const snapL  = nearestSnap(time, snapTgts, thresh);
        const snapR  = nearestSnap(time + dur, snapTgts, thresh);
        const distL  = snapL !== null ? Math.abs(time - snapL) : Infinity;
        const distR  = snapR !== null ? Math.abs(time + dur - snapR) : Infinity;
        if (distL <= distR && snapL !== null) time = snapL;
        else if (snapR !== null)              time = Math.max(0, snapR - dur);
      }
      // Dropping on a scene (video track) or on the music track replaces what's
      // there, like the panels' Apply; anywhere else adds a clip if it fits.
      const decision = resolveTimelineDrop(track, media, { cursorTime, time, videoTrack });
      if (decision.action === "reject") {
        flashReject();
        return;
      }
      onDrop(track.key, time, media, decision);
    } catch (err) { console.error("[sequencer] drop parse error:", err); }
  }

  // ── click/drag on empty track area to seek ────────────────────────────────
  // Was click-only (single jump on mouseup) -- now scrubs live on every
  // frame of the drag too, same rAF-throttled pattern as the ruler (see
  // createRafScrubber's comment for why raw mousemove needed throttling).
  function trackSec(clientX) {
    const rect = trackRef.current.getBoundingClientRect();
    // rect.left already reflects the row's current scroll position — see handleDrop.
    return Math.max(0, (clientX - rect.left) / zoom);
  }
  function onTrackMouseDown(e) {
    if (e.button !== 0 || e.target !== trackRef.current) return;
    onScrub(trackSec(e.clientX));
    const scrubber = createRafScrubber(onScrub);
    function onMove(ev) { scrubber.onMove(trackSec(ev.clientX)); }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      scrubber.stop();
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  return (
    <div ref={trackRef}
      data-track-bg="1"
      onMouseDown={onTrackMouseDown}
      onDragOver={onDragOver}
      onDrop={handleDrop}
      style={{
        position: "relative", height: TRACK_H, flexShrink: 0,
        width: totalWidth, minWidth: "100%",
        borderBottom: "0.5px solid var(--st-edge, rgba(255,255,255,0.1))",
        background: rejectFlash ? "rgba(239,68,68,0.25)" : "var(--st-well, rgba(0,0,0,0.15))",
        transition: "background 0.15s",
      }}
    >
      {/* Track tint stripe */}
      <div style={{
        position: "absolute", left: 0, top: 0, bottom: 0, width: 2,
        background: meta.color, opacity: 0.5,
      }}/>

      {track.clips.map((clip, clipIdx) => {
        const scene = clip.sceneId ? (scenes || []).find(s => s.id === clip.sceneId) : null;
        const transitionToNext = clip.transitionToNext || scene?.transitionToNext || null;
        const transitionDuration = clip.transitionDuration ?? scene?.transitionDuration ?? 0.5;
        const clipRight = (clip.startTime + (clip.trimEnd - clip.trimStart)) * zoom;
        const hasNext = clipIdx < track.clips.length - 1;
        const pipColor = transitionToNext && transitionToNext !== "cut" ? (TRANSITION_PIP[transitionToNext] || "#4dd0ff") : null;
        return (
          <React.Fragment key={clip.id}>
            <ClipBlock
              clip={clip}
              zoom={zoom}
              selected={clip.id === selected}
              trackColor={meta.color}
              trackDimColor={meta.dimColor}
              trackKey={track.key}
              trackVolume={track.volume ?? 100}
              onSelect={id => {
                dispatch({ type: "SELECT", clipId: id });
                if (clip.sceneId != null) setActiveScene?.(clip.sceneId);
              }}
              onTrimStart={onTrimStart}
              onTrimEnd={onTrimEnd}
              onDragMove={onDragMove}
              onDeleteScene={onDeleteScene}
              dispatch={dispatch}
              transitionToNext={transitionToNext}
              updateScene={updateScene}
              onOpenTransitionPanel={onOpenTransitionPanel}
              voiceInVideo={track.key === "voiceover" && voiceIsInVideo(scene)}
              onContextMenu={setCtxMenu ? e => {
                e.preventDefault();
                e.stopPropagation();
                setCtxMenu({ x: e.clientX, y: e.clientY, clip, trackKey: track.key });
              } : undefined}
            />
            {hasNext && clip.sceneId && (
              <TransitionHandle
                x={clipRight}
                color={pipColor || 'var(--st-edge, rgba(255,255,255,0.2))'}
                transitionType={transitionToNext || 'cut'}
                duration={transitionDuration}
                onDurationChange={d => {
                  updateScene?.(clip.sceneId, { transitionDuration: d });
                  dispatch({ type: "UPDATE_CLIP", clipId: clip.id, changes: { transitionDuration: d } });
                }}
                dispatch={dispatch}
                updateScene={updateScene}
                clipId={clip.id}
                sceneId={clip.sceneId}
                onOpenTransitionPanel={onOpenTransitionPanel}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
const TrackRow = memo(TrackRowBase);

// ─── Clip context menu ────────────────────────────────────────────────────────
function ClipContextMenu({ ctxMenu, onClose, dispatch, updateScene, onDeleteScene }) {
  const { x, y, clip, trackKey } = ctxMenu;
  const menuRef = useRef(null);
  const isVideo = !!clip.sceneId;
  const isBRoll = !clip.sceneId && trackKey === "broll";
  const isFX    = trackKey === "fx" || (!clip.sceneId && !isBRoll);
  // voice, music, SFX and stem clips: fade in / out are 0.3 s volume ramps in the preview and the export
  const isAudioClip = trackKey === "voiceover" || trackKey === "music" || trackKey === "sfx" || String(trackKey || "").startsWith("stem-");

  const fadeIn  = !!clip.fadeIn;
  const fadeOut = !!clip.fadeOut;

  useEffect(() => {
    function onKey(e) { if (e.key === "Escape") onClose(); }
    function onDown(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) onClose();
    }
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("click", onDown);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("click", onDown);
    };
  }, [onClose]);

  // Keep menu inside viewport
  const [pos, setPos] = useState({ left: x, top: y });
  useEffect(() => {
    if (!menuRef.current) return;
    const { width, height } = menuRef.current.getBoundingClientRect();
    setPos({
      left: Math.min(x, window.innerWidth  - width  - 8),
      top:  Math.min(y, window.innerHeight - height - 8),
    });
  }, [x, y]);

  const menuStyle = {
    position: "fixed", left: pos.left, top: pos.top, zIndex: 99999, pointerEvents: "auto",
    background: "var(--panel-bg)", border: "0.5px solid rgba(77,208,255,0.25)",
    borderRadius: 8, padding: "6px 0", minWidth: 200,
    boxShadow: "0 8px 32px rgba(0,0,0,0.6)", fontFamily: "inherit",
    fontSize: 12, color: "var(--onyx-text)",
  };
  const itemStyle = (danger) => ({
    display: "block", width: "100%", padding: "5px 14px", textAlign: "left",
    background: "none", border: "none", cursor: "pointer",
    color: danger ? "#f87171" : "var(--onyx-text)", fontSize: 12, fontFamily: "inherit",
  });
  const sectionLabel = {
    padding: "4px 14px 2px", fontSize: 10, fontWeight: 700, letterSpacing: "0.07em",
    color: "rgba(77,208,255,0.6)", textTransform: "uppercase",
  };
  const divider = { margin: "4px 0", borderTop: "0.5px solid var(--st-edge, rgba(255,255,255,0.1))" };
  const toggleItem = (active, label, onClick) => (
    <button style={{ ...itemStyle(false), display: "flex", alignItems: "center", gap: 8 }} onClick={onClick}>
      <span style={{ width: 14, height: 14, borderRadius: 3, border: "1px solid rgba(255,255,255,0.3)",
        background: active ? "#4dd0ff" : "transparent", flexShrink: 0,
        display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9,
      }}>{active ? "✓" : ""}</span>
      {label}
    </button>
  );

  return createPortal(
    <div ref={menuRef} style={menuStyle} onClick={e => e.stopPropagation()}>

      {(isVideo || isBRoll || isAudioClip) && (
        <>
          {toggleItem(fadeIn,  "Fade in (0.3s)",  () => dispatch({ type: "UPDATE_CLIP", clipId: clip.id, changes: { fadeIn:  !fadeIn  } }))}
          {toggleItem(fadeOut, "Fade out (0.3s)", () => dispatch({ type: "UPDATE_CLIP", clipId: clip.id, changes: { fadeOut: !fadeOut } }))}
          <div style={divider}/>
        </>
      )}

      {isVideo && (
        <>
          <button style={itemStyle(false)} onClick={() => {
            dispatch({ type: "DUPLICATE_CLIP", clipId: clip.id });
            onClose();
          }}>Duplicate scene</button>
          <button style={itemStyle(true)} onClick={() => {
            onDeleteScene?.(clip.sceneId);
            onClose();
          }}>Delete scene</button>
        </>
      )}

      {(isBRoll || isFX) && (
        <button style={itemStyle(false)} onClick={() => {
          dispatch({ type: "DUPLICATE_CLIP", clipId: clip.id });
          onClose();
        }}>Duplicate clip</button>
      )}

      {(isBRoll || isFX) && (
        <button style={itemStyle(true)} onClick={() => {
          dispatch({ type: "DELETE_CLIP", clipId: clip.id });
          onClose();
        }}>Delete clip</button>
      )}
    </div>,
    document.body
  );
}

// ─── Main SequencerPanel ──────────────────────────────────────────────────────
const SEQUENCER_HEIGHTS = {
  mini:   36,   // toolbar only — collapsed
  normal: 220,  // ~4 tracks visible, scrollable
  full:   680,  // all tracks + breathing room
};

// Real union of every model's supported aspect ratios (see backend
// VIDEO_MODELS' aspectRatio specs) -- "4:5" dropped since no model actually
// supports it; "21:9"/"4:3"/"3:4" added since Seedance 1 Pro/2.0 and
// wan-2.7 genuinely support them.
const RATIOS = {
  "9:16": { label: "9:16", icon: "▯" },
  "16:9": { label: "16:9", icon: "▭" },
  "1:1":  { label: "1:1",  icon: "▪" },
  "4:3":  { label: "4:3",  icon: "▭" },
  "3:4":  { label: "3:4",  icon: "▮" },
  "21:9": { label: "21:9", icon: "▬" },
};

function SequencerPanelBase({
  timelineState, dispatch,
  isPlaying, livePlayheadRef, onPlayPause,
  scenes, activeScene, setActiveScene,
  updateScene, onTightenGaps, onSetVoiceover,
  globalMusicUrl, globalMusicName,
  musicVolume, setMusicVolume, voiceoverVolume,
  totalDuration: totalDurationProp,
  onSeek,
  loopEnabled, onLoopEnabledChange,
  loopIn, loopOut, onLoopChange,
  ratio, onRatioChange,
  onUndo, onRedo,
  onSnapToBeat, canSnapToBeat,
  onUpdateActiveScene,
  captionsVisible, onCaptionsToggle,
  safeZoneEnabled, onSafeZoneToggle, safeZonePlatform, onSafeZonePlatformChange,
  onDeleteScene,
  onSfxOutOfRange,
  onReplaceMusic,
  onReplaceSceneMedia,
  theme,
  onOpenTransitionPanel,
}) {
  // Ambassador accounts: no Fadr (Detect BPM), and only the ratios their
  // exports support (src/utils/ambassador.js; the server enforces both).
  const { ambassador } = useAmbassador();
  const ambFeatures = ambassadorFeatures(ambassador);
  const ratioEntries = Object.entries(RATIOS).filter(([k]) => !ambassador || AMBASSADOR_RATIOS.includes(k) || k === ratio);
  const isOpal = theme === "opal";
  const [zoom, setZoom]           = useState(DEFAULT_ZOOM);
  const [ctxMenu, setCtxMenu]     = useState(null);
  const [colorGradeOpen, setColorGradeOpen] = useState(false);
  const [colorGradePos,  setColorGradePos]  = useState(null);
  const colorGradeRef = useRef(null);
  const colorGradePopoverRef = useRef(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [seqSize, setSeqSize]       = useState("normal"); // 'mini' | 'normal' | 'full'
  const scrollRef         = useRef(null);
  const manualScrolledAtRef = useRef(0);
  const headerRef   = useRef(null);
  const containerRef = useRef(null);

  const totalSec  = useMemo(() => {
    try { return totalDuration(timelineState) || 30; } catch { return 30; }
  }, [timelineState]);

  // Checkpoint value only -- timelineState.playhead is now updated at
  // discrete checkpoints (seek/play-start/pause/loop-wrap), not every
  // playback frame (see EditorV2's playback-engine effect). Anything here
  // that needs the true live position during playback must read
  // livePlayheadRef directly (see splitAtPlayhead) or use the
  // usePlayheadTicker hook in a small isolated leaf (see SequencerTimecode,
  // TrackAreaPlayheadLine below) rather than this variable, or the whole
  // ~1800-line component would re-render every frame again.
  const checkpointPlayhead = timelineState.playhead ?? 0;
  const selected  = timelineState.selected;
  const snapEnabled = timelineState.snap;

  // close color grade popover on outside click
  useEffect(() => {
    if (!colorGradeOpen) return;
    function onClickOutside(e) {
      const inButton  = colorGradeRef.current?.contains(e.target);
      const inPopover = colorGradePopoverRef.current?.contains(e.target);
      if (!inButton && !inPopover) setColorGradeOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [colorGradeOpen]);

  // ── BPM detection state ───────────────────────────────────────────────────
  const [beatBpm,     setBeatBpm]     = useState(null);
  const [bpmAnalysing, setBpmAnalysing] = useState(false);
  const [bpmError,    setBpmError]    = useState("");

  // First clip on the music track: what "Detect BPM" analyses.
  const musicClipUrl = useMemo(() => {
    const src = timelineState.tracks.find(t => t.key === "music")?.clips?.find(c => c.src)?.src || "";
    return src.startsWith("http") ? src : src ? `https://onyx-reelz.com${src}` : "";
  }, [timelineState.tracks]);

  // Opt-in BPM detection (Fadr analyse, 2 credits, charged server-side).
  // Previously ran automatically on every music drop and swallowed errors,
  // so users were charged for a lookup they never asked for.
  const detectBpm = useCallback(async () => {
    if (!musicClipUrl || bpmAnalysing) return;
    setBpmError("");
    setBpmAnalysing(true);
    try {
      const headers = await getAuthHeaders();
      const form = new FormData();
      form.append("url", musicClipUrl);
      const res = await fetch("/api/music/fadr/analyse", { method: "POST", headers, body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBpmError(creditErrorMessage(res.status, data) || storeSafeMessage(data.error) || "BPM detection failed. Please try again.");
      } else if (data.bpm) {
        setBeatBpm(Math.round(data.bpm));
      } else {
        setBpmError("No clear beat found in this track.");
      }
    } catch {
      setBpmError("BPM detection failed. Please try again.");
    } finally {
      setBpmAnalysing(false);
    }
  }, [musicClipUrl, bpmAnalysing]);

  const snapTgts = useMemo(() => {
    const base = snapTargets(timelineState, selected);
    if (!beatBpm || !snapEnabled) return base;
    const interval = 60 / beatBpm;
    const grid = [];
    for (let t = 0; t <= totalSec + 4; t += interval) grid.push(t);
    return [...new Set([...base, ...grid])].sort((a, b) => a - b);
  }, [timelineState, selected, beatBpm, snapEnabled, totalSec]);

  // ── auto-scroll playhead into view ────────────────────────────────────────
  // Split into two effects rather than one keyed on a live-updating
  // `playhead` value, which would re-render this whole component every
  // playback frame. While paused/scrubbing, checkpointPlayhead already
  // updates immediately on every seek (those dispatches aren't throttled,
  // only continuous playback ticking is) so this effect is enough on its own.
  useEffect(() => {
    if (!scrollRef.current) return;
    if (Date.now() - manualScrolledAtRef.current < 1500) return;
    const el   = scrollRef.current;
    const phPx = checkpointPlayhead * zoom;
    const { scrollLeft: sl, clientWidth: cw } = el;
    if (phPx < sl + 20 || phPx > sl + cw - 20) {
      const next = Math.max(0, phPx - cw / 2);
      el.scrollLeft = next;
      setScrollLeft(next);
    }
  }, [checkpointPlayhead, zoom]);

  // Auto-scroll to a clip selected from OUTSIDE the timeline (a scene-card
  // click in StoryboardPanel now dispatches SELECT for that scene's clip --
  // see StoryboardPanel.jsx's handleSceneClick) -- a click ON the timeline
  // already has its clip visible, so this is a no-op there (phPx already
  // within the viewport, same threshold check as the playhead-follow effect
  // above). Confirmed missing in a real UX audit (2026-08-27): selecting a
  // scene card never brought its timeline clip into view.
  useEffect(() => {
    if (!scrollRef.current || !selected) return;
    const clip = timelineState.tracks.flatMap(t => t.clips).find(c => c.id === selected);
    if (!clip) return;
    const el = scrollRef.current;
    const phPx = clip.startTime * zoom;
    const { scrollLeft: sl, clientWidth: cw } = el;
    if (phPx < sl + 20 || phPx > sl + cw - 20) {
      const next = Math.max(0, phPx - cw / 2);
      el.scrollLeft = next;
      setScrollLeft(next);
    }
  }, [selected]);

  // While actively playing, auto-scroll continuously from the live ref via
  // its own rAF loop -- purely imperative (direct DOM scrollLeft write),
  // only calling setScrollLeft on the rare frame that actually crosses the
  // scroll threshold, so this does not re-render SequencerPanel every frame.
  useEffect(() => {
    if (!isPlaying) return;
    let rafId;
    function tick() {
      if (Date.now() - manualScrolledAtRef.current > 1500 && scrollRef.current) {
        const el = scrollRef.current;
        const phPx = livePlayheadRef.current * zoom;
        const { scrollLeft: sl, clientWidth: cw } = el;
        if (phPx < sl + 20 || phPx > sl + cw - 20) {
          const next = Math.max(0, phPx - cw / 2);
          el.scrollLeft = next;
          setScrollLeft(next);
        }
      }
      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, zoom, livePlayheadRef]);

  const totalWidth = Math.max((totalSec + 10) * zoom, 800);

  // ── handle drop from VisualsPanel / media panel ────────────────────────────
  const handleDrop = useCallback((trackKey, startTime, media, decision = { action: "add" }) => {
    const rawUrl = media.url || media.mediaUrl || media.src || media.video_files?.[0]?.link || media.videoUrl || '';
    const fullUrl = rawUrl.startsWith('http') ? rawUrl : rawUrl ? `https://onyx-reelz.com${rawUrl}` : '';

    // Dropped on a scene: swap that scene's media, same fields as the Library's
    // Apply (EditorV2 onApplyMedia), and point its timeline clip at it.
    if (decision.action === "replace-scene") {
      const clip = decision.clip;
      if (!fullUrl || !clip?.sceneId) return;
      // EditorV2's applyMediaToScene: same as Apply, incl. fitting the scene
      // to the video's real length.
      if (onReplaceSceneMedia) {
        onReplaceSceneMedia(clip.sceneId, { ...media, url: fullUrl });
        return;
      }
      const thumb = media.thumbnail || media.thumb || fullUrl;
      const mediaType = media.mediaType || media.type
        || (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(fullUrl) ? 'video' : 'image');
      updateScene?.(clip.sceneId, { mediaUrl: fullUrl, url: fullUrl, thumbnail: thumb, stockThumb: thumb, mediaType });
      dispatch({ type: "UPDATE_CLIP", clipId: clip.id, changes: { src: fullUrl, thumbnail: thumb } });
      return;
    }
    // Audio dropped on the voice-over track over a scene: becomes that scene's voice-over (the user's own
    // recording), same fields as a generated voice (utils/ownRecording.js, applied by EditorV2).
    if (decision.action === "set-voiceover") {
      if (fullUrl && decision.clip?.sceneId != null) onSetVoiceover?.(decision.clip.sceneId, { ...media, url: fullUrl });
      return;
    }
    // Dropped on the music track: becomes the reel's music, same as Apply
    // (EditorV2 rebuilds the one spanning music clip from it).
    if (decision.action === "replace-music" && onReplaceMusic) {
      if (!fullUrl) return;
      onReplaceMusic(fullUrl, media.label || media.name || "");
      setBeatBpm(null);
      setBpmError("");
      return;
    }

    const dur = media.duration || 5;
    const clip = makeClip({
      trackKey,
      startTime,
      duration:  dur,
      trimStart: 0,
      trimEnd:   dur,
      sourceDuration: dur,
      src:       fullUrl,
      url:       fullUrl,
      type:      media.type || (["voiceover","music","sfx"].includes(trackKey) ? "audio" : "video"),
      thumbnail: media.thumbnail || media.thumb || fullUrl || "",
      label:     media.label || media.name || "",
      volume:    100,
      elementType: media.elementType || null,
      content:   media.content || null,
      position:  media.position || "middle-center",
      size:      media.size || 80,
      opacity:   media.opacity || 100,
    });
    dispatch({ type: "ADD_CLIP", clip });

    // SFX dropped past the end of the last scene has nothing to attach to at
    // render time (buildV2RenderRequest only matches sfx clips that overlap a
    // scene's span) and would otherwise be silently excluded from the export.
    // Don't block the drop — just surface it immediately instead of letting
    // the user find out only after exporting.
    if (trackKey === "sfx") {
      const videoTrack = timelineState.tracks.find(t => t.key === "video");
      const videoEnd = (videoTrack?.clips || []).reduce((max, c) => {
        const end = (c.startTime || 0) + ((c.trimEnd || c.duration || 0) - (c.trimStart || 0));
        return Math.max(max, end);
      }, 0);
      if (startTime >= videoEnd) onSfxOutOfRange?.();
    }

    // A new music clip invalidates the old beat grid. BPM detection is no
    // longer automatic: it costs credits (Fadr analyse), so it only runs when
    // the user clicks "Detect BPM" (detectBpm below).
    if (trackKey === "music" && fullUrl) {
      setBeatBpm(null);
      setBpmError("");
    }
  }, [dispatch, timelineState, updateScene, onSfxOutOfRange, onReplaceMusic, onReplaceSceneMedia, onSetVoiceover]);

  // ── scrub ─────────────────────────────────────────────────────────────────
  const handleScrub = useCallback((time) => {
    dispatch({ type: "SEEK", time: Math.max(0, time) });
    onSeek?.(time / Math.max(totalSec, 1));
  }, [dispatch, onSeek, totalSec]);

  // ── zoom wheel — native listener so preventDefault works on passive scroll ──
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    function handleWheel(e) {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setZoom(z => clamp(z * (e.deltaY < 0 ? 1.15 : 0.87), MIN_ZOOM, MAX_ZOOM));
      } else {
        e.preventDefault();
        e.stopPropagation();
        if (scrollRef.current) {
          manualScrolledAtRef.current = Date.now();
          const nextX = Math.max(0, scrollRef.current.scrollLeft + e.deltaX);
          scrollRef.current.scrollLeft = nextX;
          setScrollLeft(nextX);
          const nextTop = Math.max(0, scrollRef.current.scrollTop + e.deltaY);
          scrollRef.current.scrollTop = nextTop;
          if (headerRef.current) headerRef.current.scrollTop = nextTop;
        }
      }
    }
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  // When height mode changes, reset scroll to top
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [seqSize]);

  function splitAtPlayhead() {
    if (!selected) return;
    // Read the live ref when playing -- checkpointPlayhead would be stale
    // (only synced at discrete checkpoints during active playback), and
    // splitting is a committed mutation, not just a visual display.
    const atTime = isPlaying ? livePlayheadRef.current : checkpointPlayhead;
    dispatch({ type: "SPLIT_CLIP", clipId: selected, atTime });
  }

  function deleteSelected() {
    if (!selected) return;
    dispatch({ type: "DELETE_CLIP", clipId: selected });
  }

  function toggleMuteSelected() {
    if (!selected) return;
    const clip = timelineState.tracks.flatMap(t => t.clips).find(c => c.id === selected);
    if (!clip) return;
    dispatch({ type: "UPDATE_CLIP", clipId: selected, changes: { muted: !clip.muted } });
  }

  function applySlowMo() {
    if (!loopEnabled || loopIn === null || loopOut === null || loopOut <= loopIn) return;
    dispatch({ type: "SLOW_MO_REGION", loopIn, loopOut });
  }

  // "Fade down under voice": the music clip's volume keyframes from where the voice-over clips sit
  const [duckLevel, setDuckLevel] = useState("medium");
  const voiceClips = useMemo(() => timelineState.tracks.find(t => t.key === "voiceover")?.clips || [], [timelineState.tracks]);
  const fadeMusicUnderVoice = useCallback((clip) => {
    const points = duckPoints({ spans: voiceSpans(voiceClips), clipStart: clip.startTime || 0, clipLength: (clip.trimEnd - clip.trimStart) || 0, level: DUCK_LEVELS[duckLevel] });
    if (points) dispatch({ type: "SET_VOLUME_POINTS", clipId: clip.id, points, gesture: newGestureId() });
  }, [voiceClips, duckLevel, dispatch]);
  const selectedClip = useMemo(() =>
    timelineState.tracks.flatMap(t => t.clips).find(c => c.id === selected) || null,
  [timelineState.tracks, selected]);
  // The music clip has no volume of its own: the export (and the preview) play it at the one Music volume, so its slider here IS that
  // slider (it used to be a dead copy of the default 60 that changed nothing).
  const selectedIsMusic = useMemo(() => !!selected && !!timelineState.tracks.find(t => t.key === "music")?.clips.some(c => c.id === selected), [timelineState.tracks, selected]);

  const tracks = useMemo(() => {
    const base = TRACK_ORDER.map(key => timelineState.tracks.find(t => t.key === key)).filter(Boolean);
    const stems = timelineState.tracks.filter(t => t.key?.startsWith("stem-") || t.type === "stem");
    return [...base, ...stems];
  }, [timelineState.tracks]);

  return (
    <>
    <div
      ref={containerRef}
      style={{
        display: "flex", flexDirection: "column",
        background: "var(--panel-bg)",
        borderTop: "0.5px solid var(--onyx-hairline-strong)",
        userSelect: "none",
        height: SEQUENCER_HEIGHTS[seqSize],
        flexShrink: 0,
        overflow: "hidden",
        position: "relative",
        transition: "height 0.2s ease",
      }}
    >
      {/* ── top toolbar ──────────────────────────────────────────────────── */}
      <div style={{
        height: 36, flexShrink: 0, display: "flex", alignItems: "center",
        padding: "0 8px", gap: 4,
        borderBottom: isOpal ? "0.5px solid rgba(0,0,0,0.1)" : "0.5px solid var(--st-edge, rgba(255,255,255,0.1))",
        background: "transparent",
        color: isOpal ? "#06121b" : "inherit",
      }}>
        <TlBtn onClick={() => { document.activeElement?.blur(); onPlayPause(); }} title={isPlaying ? "Pause (Space)" : "Play (Space)"}>
          {isPlaying ? <PauseIcon/> : <PlayIcon/>}
        </TlBtn>

        <Div/>

        <TlBtn onClick={splitAtPlayhead} title="Split at playhead" tip="editor.split" disabled={!selected}>
          <ScissorsIcon/><span className="onyx-tl-label">Cut</span>
        </TlBtn>
        <TlBtn onClick={deleteSelected} title="Delete selected (Del)" tip="editor.delete" disabled={!selected}>
          <TrashIcon/><span className="onyx-tl-label">Delete</span>
        </TlBtn>
        <TlBtn onClick={toggleMuteSelected} title="Mute selected" disabled={!selected}>
          <MuteIcon/><span className="onyx-tl-label">Mute</span>
        </TlBtn>
        <TlBtn onClick={() => selected && dispatch({ type:"DUPLICATE_CLIP", clipId:selected })}
          title="Duplicate clip (Cmd+D)" disabled={!selected}>
          ⧉<span className="onyx-tl-label">Duplicate</span>
        </TlBtn>

        <Div/>

        <TlBtn
          onClick={() => dispatch({ type: "TOGGLE_SNAP" })}
          title="Magnetic snap (S)"
          tip="editor.snap"
          active={snapEnabled}
        >
          <MagnetIcon/><span className="onyx-tl-label">Snap</span>
        </TlBtn>
        <TlBtn
          onClick={() => dispatch({ type: "SNAP_ALL_VO_TO_SCENES" })}
          title="Snap all voiceovers back to their scenes"
        >
          🔗<span className="onyx-tl-label">Snap VO</span>
        </TlBtn>
        {onTightenGaps && (
          <TlBtn
            onClick={onTightenGaps}
            title="Tighten gaps: shorten each scene to its voice plus 0.3 s of silence. Videos longer than their voice are left alone."
          >
            <span style={{ fontSize: 10, whiteSpace: "nowrap" }}>Tighten gaps</span>
          </TlBtn>
        )}
        {onSnapToBeat && (
          <TlBtn
            onClick={onSnapToBeat}
            title={canSnapToBeat ? "Snap cuts to the beat of the music" : "Snap cuts to beat: needs music and at least two scenes"}
            disabled={!canSnapToBeat}
          >
            🎵<span className="onyx-tl-label">Snap to beat</span>
          </TlBtn>
        )}

        <Div/>

        <TlBtn
          onClick={() => onLoopEnabledChange?.(!loopEnabled)}
          title={loopEnabled ? "Loop: on — click to disable" : "Loop: off — Shift+drag the ruler to set a region, then enable"}
          tip="editor.loop"
          active={loopEnabled}
        >
          <LoopIcon/><span className="onyx-tl-label">Loop</span>
        </TlBtn>
        {loopEnabled && loopOut !== null && loopOut > loopIn && (
          <span style={{ fontSize: 9, fontFamily: "monospace", color: "#4dd0ff",
            background: "rgba(77,208,255,0.1)", border: "0.5px solid rgba(77,208,255,0.3)",
            borderRadius: 4, padding: "1px 5px", letterSpacing: "0.02em" }}>
            {fmtTime(loopIn)}–{fmtTime(loopOut)}
          </span>
        )}
        <TlBtn
          onClick={applySlowMo}
          title="Slow Mo — split loop region and apply 0.5× speed"
          disabled={!(loopEnabled && loopIn !== null && loopOut !== null && loopOut > loopIn)}
        >
          <span style={{ fontSize: 10, letterSpacing: "-0.03em" }}>0.5×</span>
        </TlBtn>

        <Div/>

        <span style={{ fontSize: 9.5, color: isOpal ? "rgba(6,18,27,0.6)" : "var(--onyx-text-faint)", fontFamily: "monospace", minWidth: 36 }}>
          {Math.round(zoom)}px/s
        </span>
        <input type="range" min={MIN_ZOOM} max={MAX_ZOOM} step={5} value={zoom}
          onChange={e => setZoom(Number(e.target.value))}
          style={{ width: 72, accentColor: "var(--onyx-cyan)", cursor: "pointer" }}/>

        <div style={{ flex: 1 }}/>

        <SequencerTimecode
          livePlayheadRef={livePlayheadRef}
          isPlaying={isPlaying}
          checkpointPlayhead={checkpointPlayhead}
          totalSec={totalSec}
          isOpal={isOpal}
        />

        <Div/>

        {/* BPM: opt-in detection (2 credits), then the beat-grid indicator */}
        {ambFeatures.fadr && musicClipUrl && !beatBpm && !bpmAnalysing && (
          <button
            onClick={detectBpm}
            data-tip="editor.detectBpm"
            style={{ fontSize: 9.5, fontFamily: "monospace", color: "#a78bfa", background: "transparent", border: "0.5px solid rgba(124,58,237,0.4)", borderRadius: 4, padding: "1px 6px", cursor: "pointer" }}>
            ♩ Detect BPM · 2 credits
          </button>
        )}
        {bpmError && !bpmAnalysing && (
          <span role="alert" title={bpmError} style={{ fontSize: 9.5, color: "#f87171", maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {bpmError}
          </span>
        )}
        {bpmAnalysing && (
          <span style={{ fontSize: 9.5, color: "rgba(167,139,250,0.6)", fontFamily: "monospace" }} title="Detecting BPM…">
            ♩ …
          </span>
        )}
        {beatBpm && !bpmAnalysing && (
          <span
            onClick={() => setBeatBpm(null)}
            title={`Beat grid: ${beatBpm} BPM — click to clear`}
            style={{ fontSize: 9.5, fontFamily: "monospace", color: "#a78bfa", background: "rgba(124,58,237,0.18)", border: "0.5px solid rgba(124,58,237,0.4)", borderRadius: 4, padding: "1px 6px", cursor: "pointer" }}>
            ♩ {beatBpm}
          </span>
        )}

        <Div/>

        {/* Ratio dropdown */}
        {ratio && onRatioChange && (
          <>
            <Div/>
            <select
              value={ratio}
              onChange={e => onRatioChange(e.target.value)}
              style={{
                background: "var(--chip-bg)", border: "0.5px solid var(--onyx-hairline-strong)",
                borderRadius: 5, padding: "3px 6px", fontSize: 10, color: "var(--onyx-text-dim)",
                cursor: "pointer", fontFamily: "inherit", outline: "none",
              }}
            >
              {ratioEntries.map(([k, r]) => (
                <option key={k} value={k}>
                  {r.icon} {r.label}{ambassador && !AMBASSADOR_RATIOS.includes(k) ? " (can't export)" : ""}
                </option>
              ))}
            </select>
          </>
        )}

        {/* Undo / Redo */}
        {onUndo && (
          <>
            <Div/>
            <button onClick={onUndo} aria-label="Undo" data-tip="editor.undo" style={{ background: "var(--chip-bg)", border: "0.5px solid var(--st-edge, rgba(255,255,255,0.1))", borderRadius: 6, padding: "3px 8px", cursor: "pointer", color: "var(--onyx-text-dim)", fontSize: 11, fontFamily: "inherit" }}>↩</button>
            <button onClick={onRedo} aria-label="Redo" data-tip="editor.redo" style={{ background: "var(--chip-bg)", border: "0.5px solid var(--st-edge, rgba(255,255,255,0.1))", borderRadius: 6, padding: "3px 8px", cursor: "pointer", color: "var(--onyx-text-dim)", fontSize: 11, fontFamily: "inherit" }}>↪</button>
          </>
        )}

        {/* Color grade */}
        {onUpdateActiveScene && (
          <>
            <Div/>
            <div ref={colorGradeRef}>
              <button
                onClick={() => {
                  if (!colorGradeOpen && colorGradeRef.current) {
                    const r = colorGradeRef.current.getBoundingClientRect();
                    setColorGradePos({ bottom: window.innerHeight - r.top + 6, right: window.innerWidth - r.right });
                  }
                  setColorGradeOpen(p => !p);
                }}
                aria-label="Colour grade" data-tip="editor.colourGrade"
                style={{ background: colorGradeOpen ? "rgba(77,208,255,0.12)" : "var(--chip-bg)", border: `0.5px solid ${colorGradeOpen ? "rgba(77,208,255,0.4)" : "var(--onyx-hairline-strong)"}`, borderRadius: 6, padding: "3px 8px", cursor: "pointer", color: colorGradeOpen ? "#4dd0ff" : "var(--onyx-text-dim)", fontSize: 13, fontFamily: "inherit", display: "flex", alignItems: "center" }}
              >◑</button>
              {colorGradeOpen && colorGradePos && createPortal(
                <div ref={colorGradePopoverRef} style={{ position: "fixed", bottom: colorGradePos.bottom, right: colorGradePos.right, width: 200, background: "rgba(10,14,22,0.97)", border: "0.5px solid var(--st-edge, rgba(255,255,255,0.1))", borderRadius: 10, padding: "12px 14px", boxShadow: "0 8px 32px rgba(0,0,0,0.5)", zIndex: 9999 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: "var(--onyx-text-dim)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Colour grade</span>
                    <HelpTooltip topic="colorGrade" />
                  </div>
                  {[["Brightness","brightness"],["Contrast","contrast"],["Saturation","saturation"]].map(([label, key]) => {
                    const activeSceneObj = (scenes || []).find(s => s.id === activeScene);
                    const val = activeSceneObj?.[key] ?? 50;
                    return (
                      <div key={key} style={{ marginBottom: 10 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                          <span style={{ fontSize: 10, fontWeight: 600, color: "var(--onyx-text-faint)", textTransform: "uppercase", letterSpacing: "0.07em" }}>{label}</span>
                          <span style={{ fontSize: 10, color: "var(--onyx-text-faint)", fontFamily: "monospace" }}>{val}</span>
                        </div>
                        <div style={{ position: "relative", height: 4, background: "var(--chip-bg-strong)", borderRadius: 2 }}>
                          <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: val + "%", background: "linear-gradient(90deg,#1aa3d6,#4dd0ff)", borderRadius: 2 }}/>
                          <input type="range" min={0} max={100} value={val} onChange={e => onUpdateActiveScene({ [key]: Number(e.target.value) })} style={{ position: "absolute", inset: 0, width: "100%", opacity: 0, cursor: "pointer", height: "100%" }}/>
                          <div style={{ position: "absolute", left: val + "%", top: "50%", transform: "translate(-50%,-50%)", width: 10, height: 10, borderRadius: "50%", background: "var(--panel-bg)", boxShadow: "0 2px 6px rgba(0,0,0,0.35)", pointerEvents: "none" }}/>
                        </div>
                      </div>
                    );
                  })}
                  {updateScene && (() => {
                    const activeSceneObj = (scenes || []).find(s => s.id === activeScene);
                    const gradeVals = {
                      brightness: activeSceneObj?.brightness ?? 50,
                      contrast:   activeSceneObj?.contrast   ?? 50,
                      saturation: activeSceneObj?.saturation ?? 50,
                    };
                    return (
                      <button
                        onClick={() => (scenes || []).forEach(s => updateScene(s.id, gradeVals))}
                        style={{ width: "100%", marginTop: 4, padding: "5px 0", background: "rgba(77,208,255,0.08)", border: "0.5px solid rgba(77,208,255,0.25)", borderRadius: 6, cursor: "pointer", color: "rgba(77,208,255,0.8)", fontSize: 10, fontFamily: "inherit", letterSpacing: "0.05em" }}
                      >Apply to all scenes</button>
                    );
                  })()}

                  {/* Trend-Informed Style System v1 -- lives in the same
                      popover as the manual brightness/contrast/saturation
                      grade above (reuses the existing "Apply to all scenes"
                      pattern) rather than a new modal, since both are
                      per-scene visual-look controls with the same shape of
                      interaction. */}
                  {onUpdateActiveScene && (() => {
                    const activeSceneObj = (scenes || []).find(s => s.id === activeScene);
                    const activePresetId = activeSceneObj?.stylePresetId || null;
                    const activeOptions = activeSceneObj?.stylePresetOptions || {};
                    return (
                      <div style={{ marginTop: 12, paddingTop: 10, borderTop: "0.5px solid var(--st-edge, rgba(255,255,255,0.1))" }}>
                        <div style={{ fontSize: 10, fontWeight: 600, color: "var(--onyx-text-faint)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 6 }}>Style</div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: activePresetId === "vhs-analog" ? 6 : 0 }}>
                          {STYLE_PRESETS.map((preset) => {
                            const active = activePresetId === preset.id;
                            return (
                              <button
                                key={preset.id}
                                title={preset.description}
                                onClick={() => onUpdateActiveScene(active
                                  ? { stylePresetId: null, stylePresetOptions: null }
                                  : { stylePresetId: preset.id, stylePresetOptions: preset.defaultOptions || {} }
                                )}
                                style={{ padding: "4px 10px", borderRadius: 14, border: `0.5px solid ${active ? "rgba(77,208,255,0.5)" : "var(--onyx-hairline-strong)"}`, background: active ? "rgba(77,208,255,0.14)" : "var(--chip-bg)", color: active ? "#4dd0ff" : "var(--onyx-text-dim)", cursor: "pointer", fontSize: 10, fontWeight: 600, fontFamily: "inherit" }}
                              >
                                {preset.name}
                              </button>
                            );
                          })}
                        </div>
                        {activePresetId === "vhs-analog" && (
                          <div style={{ display: "flex", gap: 6 }}>
                            {(STYLE_PRESETS.find(p => p.id === "vhs-analog")?.decadeOptions || []).map((decade) => {
                              const active = (activeOptions.decade || "90s") === decade;
                              return (
                                <button
                                  key={decade}
                                  onClick={() => onUpdateActiveScene({ stylePresetOptions: { ...activeOptions, decade } })}
                                  style={{ padding: "3px 8px", borderRadius: 10, border: `0.5px solid ${active ? "rgba(77,208,255,0.5)" : "var(--onyx-hairline-strong)"}`, background: active ? "rgba(77,208,255,0.1)" : "transparent", color: active ? "#4dd0ff" : "var(--onyx-text-faint)", cursor: "pointer", fontSize: 9, fontFamily: "inherit" }}
                                >
                                  {decade}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {updateScene && activePresetId && (
                          <button
                            onClick={() => (scenes || []).forEach(s => updateScene(s.id, { stylePresetId: activePresetId, stylePresetOptions: activeOptions }))}
                            style={{ width: "100%", marginTop: 8, padding: "5px 0", background: "rgba(77,208,255,0.08)", border: "0.5px solid rgba(77,208,255,0.25)", borderRadius: 6, cursor: "pointer", color: "rgba(77,208,255,0.8)", fontSize: 10, fontFamily: "inherit", letterSpacing: "0.05em" }}
                          >Apply to all scenes</button>
                        )}
                      </div>
                    );
                  })()}
                </div>,
                document.body
              )}
            </div>
          </>
        )}

        {/* Captions toggle */}
        {onCaptionsToggle !== undefined && (
          <>
            <Div/>
            <button
              onClick={() => onCaptionsToggle?.()}
              aria-label="Toggle captions preview" data-tip="editor.captions"
              style={{ background: captionsVisible ? "rgba(77,208,255,0.12)" : "var(--chip-bg)", border: `0.5px solid ${captionsVisible ? "rgba(77,208,255,0.4)" : "var(--onyx-hairline-strong)"}`, borderRadius: 6, padding: "3px 8px", cursor: "pointer", color: captionsVisible ? "#4dd0ff" : "var(--onyx-text-faint)", fontSize: 11, fontWeight: 700, fontFamily: "inherit" }}
            >CC</button>
            <HelpTooltip topic="captions" />
          </>
        )}

        {/* Safe zone overlay toggle — passive reference guide, no auto-enforcement */}
        {onSafeZoneToggle !== undefined && (
          <>
            <Div/>
            <button
              onClick={() => onSafeZoneToggle?.()}
              aria-label="Toggle platform safe-zone overlay" data-tip="editor.safeZone"
              style={{ background: safeZoneEnabled ? "rgba(255,80,80,0.12)" : "var(--chip-bg)", border: `0.5px solid ${safeZoneEnabled ? "rgba(255,80,80,0.4)" : "var(--onyx-hairline-strong)"}`, borderRadius: 6, padding: "3px 8px", cursor: "pointer", color: safeZoneEnabled ? "#ff6b6b" : "var(--onyx-text-faint)", fontSize: 11, fontWeight: 700, fontFamily: "inherit" }}
            >Safe Zone</button>
            {safeZoneEnabled && (
              <select
                value={safeZonePlatform}
                onChange={e => onSafeZonePlatformChange?.(e.target.value)}
                style={{ background: "var(--chip-bg)", border: "0.5px solid var(--onyx-hairline-strong)", borderRadius: 6, padding: "3px 6px", color: "var(--onyx-text-dim)", fontSize: 11, fontFamily: "inherit", cursor: "pointer" }}
              >
                {SAFE_ZONE_PLATFORMS.map(p => (
                  <option key={p} value={p}>{PLATFORM_SAFE_ZONES[p].label}</option>
                ))}
              </select>
            )}
          </>
        )}

        {/* Height controls */}
        {[
          { key: "mini",   label: "▁", title: "Collapse sequencer" },
          { key: "normal", label: "▄", title: "Normal view" },
          { key: "full",   label: "█", title: "Full view" },
        ].map(({ key, label, title }) => (
          <TlBtn key={key} onClick={() => setSeqSize(key)} active={seqSize === key} title={title}>
            <span style={{ fontSize: 11 }}>{label}</span>
          </TlBtn>
        ))}

        <HelpTooltip topic="sequencer" />

        {selectedClip && (
          <>
            <Div/>
            <span style={{ fontSize: 9.5, color: isOpal ? "rgba(6,18,27,0.6)" : "var(--onyx-text-faint)" }}>
              {selectedClip.label || "Clip"} · {(selectedClip.trimEnd - selectedClip.trimStart).toFixed(1)}s
            </span>
            <input type="range" min={0} max={100} step={1} {...(selectedIsMusic ? {} : volumeSliderGesture.bind)}
              value={selectedIsMusic ? (musicVolume ?? 60) : (selectedClip.volume ?? 100)}
              onChange={e => selectedIsMusic
                ? setMusicVolume?.(Number(e.target.value))
                : dispatch({ type: "VOLUME_CLIP", clipId: selected, volume: Number(e.target.value), gesture: volumeSliderGesture.id() })}
              style={{ width: 56, accentColor: "var(--onyx-cyan)", cursor: "pointer" }}
              title={selectedIsMusic ? "Music volume (the same as the Music panel's slider)" : "Clip volume"}/>
            <span style={{ fontSize: 9, color: isOpal ? "rgba(6,18,27,0.6)" : "var(--onyx-text-faint)", fontFamily: "monospace", minWidth: 22 }}>
              {selectedIsMusic ? (musicVolume ?? 60) : (selectedClip.volume ?? 100)}%
            </span>
            {/* Speed controls -- explicit "Speed" label + divider before the
                ramp-preset group added 2026-08-27 (UX audit finding: these
                read as loose unlabeled buttons crammed at the toolbar's
                edge, easy to miss entirely). */}
            <span style={{ fontSize: 9.5, color: isOpal ? "rgba(6,18,27,0.6)" : "var(--onyx-text-faint)", marginLeft: 8 }}>Speed</span>
            <div style={{ display:"flex", alignItems:"center", gap:4, marginLeft:4 }}>
              {[0.25, 0.5, 1, 1.5, 2].map(s => (
                <button key={s} onClick={() => dispatch({ type:"SPEED_CLIP", clipId:selectedClip.id, speed:s })}
                  style={{ padding:"2px 6px", fontSize:10, borderRadius:4, border:"none", cursor:"pointer",
                    background: (selectedClip.speed||1)===s ? "var(--onyx-cyan)" : "var(--chip-bg)",
                    color: (selectedClip.speed||1)===s ? "#06121b" : "var(--onyx-text-dim)" }}>
                  {s}x
                </button>
              ))}
            </div>
            {selectedClip.trackKey === "video" && (
              <>
              <Div/>
              <div style={{ display:"flex", alignItems:"center", gap:4 }}>
                {Object.entries(SPEED_RAMP_PRESETS).map(([key, preset]) => (
                  <button key={key}
                    onClick={() => dispatch({ type:"SPEED_RAMP_PRESET", clipId:selectedClip.id, preset:key })}
                    title={`${preset.label} -- splits this clip into ${preset.segments.length} segments at preset speeds`}
                    style={{ padding:"2px 6px", fontSize:10, borderRadius:4, border:"none", cursor:"pointer",
                      background: selectedClip.speedRampPreset===key ? "var(--onyx-cyan)" : "var(--chip-bg)",
                      color: selectedClip.speedRampPreset===key ? "#06121b" : "var(--onyx-text-dim)" }}>
                    {preset.label}
                  </button>
                ))}
              </div>
              </>
            )}
            {selectedClip.trackKey === "music" && (
              <>
              <Div/>
              {(() => {
                const clipLen = (selectedClip.trimEnd - selectedClip.trimStart) || 0;
                const any = !!duckPoints({ spans: voiceSpans(voiceClips), clipStart: selectedClip.startTime || 0, clipLength: clipLen });
                return (
                  <div style={{ display:"flex", alignItems:"center", gap:4 }}>
                    <TlBtn
                      onClick={() => fadeMusicUnderVoice(selectedClip)}
                      disabled={!any}
                      title={any ? "Fade down under voice: sets volume keyframes so the music dips under every voice-over and comes back up between them. Drag the points to adjust." : "No voice-over under this music clip to fade under"}
                    >
                      <span style={{ fontSize: 10, whiteSpace: "nowrap" }}>Fade down under voice</span>
                    </TlBtn>
                    <select value={duckLevel} onChange={(e) => setDuckLevel(e.target.value)} title="How far the music dips under a voice"
                      style={{ fontSize: 10, background: "var(--chip-bg)", color: "var(--onyx-text-dim)", border: "none", borderRadius: 4, padding: "2px 4px" }}>
                      <option value="subtle">Subtle</option><option value="medium">Medium</option><option value="strong">Strong</option>
                    </select>
                  </div>
                );
              })()}
              </>
            )}
            {selectedClip.trackKey === "voiceover" && selectedClip.sceneId && (
              <TlBtn
                onClick={() => dispatch({ type: "SNAP_VO_TO_SCENE", clipId: selected })}
                title={`Snap voiceover to scene ${selectedClip.sceneId}`}
              >
                🔗<span className="onyx-tl-label">Snap VO</span>
              </TlBtn>
            )}
          </>
        )}
      </div>

      {/* ── body: header col + scrollable area ──────────────────────────── */}
      <div style={{ flex: 1, display: "flex", minHeight: 0, overflow: "visible" }}>

        {/* Track header column — scrolls in sync with track area */}
        <div ref={headerRef} style={{
          width: HEADER_W, flexShrink: 0,
          borderRight: "0.5px solid var(--st-edge, rgba(255,255,255,0.1))",
          display: "flex", flexDirection: "column",
          overflowY: "scroll",  // allows scrollTop assignment; scrollbar hidden below
          scrollbarWidth: "none",
        }}>
          <div style={{ height: RULER_H, flexShrink: 0, borderBottom: "0.5px solid var(--st-edge, rgba(255,255,255,0.1))" }}/>

          {tracks.map(track => {
            const meta = trackMeta(track);
            const vol  = track.volume ?? 100;
            const muted = !!track.muted;
            return (
              <div key={track.key} style={{
                height: TRACK_H, flexShrink: 0, display: "flex", flexDirection: "column",
                justifyContent: "center",
                padding: "4px 6px 4px 8px", gap: 2,
                borderBottom: isOpal ? "0.5px solid rgba(0,0,0,0.08)" : "0.5px solid var(--st-edge, rgba(255,255,255,0.1))",
                background: "transparent",
              }}>
                {/* icon + label */}
                <div style={{ display: "flex", alignItems: "center", gap: 4, overflow: "hidden" }}>
                  <span style={{ display: "flex", opacity: 0.75, flexShrink: 0, color: isOpal ? "#06121b" : meta.color }}>{TRACK_ICON_SVG[track.key]}</span>
                  <span style={{ fontSize: 9, fontWeight: 600, letterSpacing: "0.06em",
                    textTransform: "uppercase", color: isOpal ? "#06121b" : meta.color, opacity: 0.9,
                    overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                  }}>
                    {meta.label}
                  </span>
                </div>
                {/* mute + volume */}
                <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                  <button
                    onClick={e => { e.stopPropagation(); dispatch({ type: "TRACK_MUTE", trackKey: track.key }); }}
                    title={muted ? "Unmute track" : "Mute track"}
                    style={{
                      width: 18, height: 14, borderRadius: 3, border: "none", padding: 0,
                      background: muted ? "rgba(239,68,68,0.75)" : "var(--onyx-hairline)",
                      color: muted ? "#fff" : "var(--onyx-text-dim)",
                      cursor: "pointer", fontSize: 8, fontWeight: 700, flexShrink: 0,
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}
                  >M</button>
                  <input
                    type="range" min={0} max={100} step={1}
                    value={vol}
                    onChange={e => dispatch({ type: "TRACK_VOLUME", trackKey: track.key, volume: Number(e.target.value) })}
                    title={`Track volume: ${vol}%`}
                    style={{ flex: 1, height: 3, cursor: "pointer", accentColor: meta.color, minWidth: 0 }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Scrollable tracks area */}
        <div
          ref={scrollRef}
          data-sequencer-scroll
          onScroll={e => {
            setScrollLeft(e.currentTarget.scrollLeft);
            if (headerRef.current && headerRef.current.scrollTop !== e.currentTarget.scrollTop)
              headerRef.current.scrollTop = e.currentTarget.scrollTop;
          }}
          onClick={e => {
            if (e.target === e.currentTarget || e.target.getAttribute('data-track-bg')) {
              dispatch({ type: "SELECT", clipId: null });
            }
          }}
          style={{
            flex: 1, overflowX: "auto", overflowY: "auto", position: "relative",
            scrollbarWidth: "thin",
            scrollbarColor: "var(--st-edge, rgba(255,255,255,0.1)) transparent",
          }}
        >
          <div style={{ width: totalWidth, position: "relative", display: "flex", flexDirection: "column" }}>

            <Ruler
              zoom={zoom}
              scrollLeft={scrollLeft}
              totalSec={totalSec}
              onScrub={handleScrub}
              livePlayheadRef={livePlayheadRef}
              isPlaying={isPlaying}
              checkpointPlayhead={checkpointPlayhead}
              loopEnabled={!!loopEnabled}
              loopIn={loopIn ?? 0}
              loopOut={loopOut ?? null}
              onLoopChange={onLoopChange}
            />

            {tracks.map(track => (
              <TrackRow
                key={track.key}
                track={track}
                videoTrack={tracks.find(t => t.key === "video")}
                zoom={zoom}
                scrollLeft={scrollLeft}
                selected={selected}
                totalWidth={totalWidth}
                onSelect={id => dispatch({ type: "SELECT", clipId: id })}
                onScrub={handleScrub}
                onDrop={handleDrop}
                dispatch={dispatch}
                snapEnabled={snapEnabled}
                snapTgts={snapTgts}
                onDeleteScene={onDeleteScene}
                scenes={scenes}
                setCtxMenu={setCtxMenu}
                updateScene={updateScene}
                setActiveScene={setActiveScene}
                onOpenTransitionPanel={onOpenTransitionPanel}
              />
            ))}

            {/* Loop region overlay across all tracks */}
            {loopEnabled && loopOut !== null && loopOut > (loopIn ?? 0) && (
              <div style={{
                position: "absolute",
                left: (loopIn ?? 0) * zoom,
                width: (loopOut - (loopIn ?? 0)) * zoom,
                top: RULER_H, bottom: 0,
                background: "rgba(77,208,255,0.055)",
                borderLeft:  "1px solid rgba(77,208,255,0.35)",
                borderRight: "1px solid rgba(77,208,255,0.35)",
                pointerEvents: "none",
                zIndex: 2,
              }}/>
            )}

            {/* Playhead line across all tracks — isolated leaf, ticks at 60fps independently */}
            <TrackAreaPlayheadLine
              livePlayheadRef={livePlayheadRef}
              isPlaying={isPlaying}
              checkpointPlayhead={checkpointPlayhead}
              zoom={zoom}
            />

            {/* Drop hint overlay when empty */}
            {timelineState.tracks.every(t => t.clips.length === 0) && (
              <div style={{
                position: "absolute", inset: `${RULER_H}px 0 0 0`,
                display: "flex", alignItems: "center", justifyContent: "center",
                pointerEvents: "none",
              }}>
                <span style={{ fontSize: 11, color: "var(--onyx-text-mute)", letterSpacing: "0.1em", textTransform: "uppercase" }}>
                  Drag media here or generate scenes →
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>

    {ctxMenu && (
      <ClipContextMenu
        ctxMenu={ctxMenu}
        onClose={() => setCtxMenu(null)}
        dispatch={dispatch}
        updateScene={updateScene}
        onDeleteScene={onDeleteScene}
      />
    )}
    </>
  );
}
// Memoized: timelineState (and every other prop) now only gets a new
// reference at discrete checkpoints (seek/play-start/pause/loop-wrap), not
// every playback frame -- see EditorV2's playback-engine effect. Combined
// with TrackRow/Ruler also being memoized, this is what actually stops the
// ~1800-line render tree from re-running 60x/sec during playback.
export default memo(SequencerPanelBase);

// ─── micro icon components ────────────────────────────────────────────────────
// `tip` (an id in data/tooltips.js) replaces the native title tooltip; the title text then
// becomes the accessible name.
function TlBtn({ onClick, title, tip, disabled, active, children }) {
  // The tip goes through TipWrap so it still shows while the button is disabled.
  return (
    <TipWrap tip={tip}>
      <button className="onyx-tl-btn" onClick={onClick} title={tip ? undefined : title} aria-label={tip ? title : undefined} disabled={disabled} style={{
        minWidth: 30, height: 30, padding: "0 7px", gap: 5, borderRadius: 6, border: "none",
        background: active ? "rgba(77,208,255,0.15)" : "transparent",
        color: disabled ? "var(--onyx-text-faint)" : active ? "var(--st-acc, #4dd0ff)" : "var(--onyx-text-dim)",
        cursor: disabled ? "default" : "pointer",
        display: "flex", alignItems: "center", justifyContent: "center",
        transition: "background 0.1s, color 0.1s",
        flexShrink: 0,
      }}>
        {children}
      </button>
    </TipWrap>
  );
}

function Div() {
  return <div style={{ width: 0.5, height: 16, background: "var(--onyx-hairline)", flexShrink: 0 }}/>;
}

function PlayIcon() {
  return <svg width={12} height={12} viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l12 7-12 7V5z"/></svg>;
}
function PauseIcon() {
  return <svg width={12} height={12} viewBox="0 0 24 24" fill="currentColor">
    <rect x={6} y={5} width={4} height={14} rx={1}/>
    <rect x={14} y={5} width={4} height={14} rx={1}/>
  </svg>;
}
function ScissorsIcon() {
  return <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    <circle cx={6} cy={6} r={3}/><circle cx={6} cy={18} r={3}/>
    <line x1={20} y1={4} x2={8.12} y2={15.88}/>
    <line x1={14.47} y1={14.48} x2={20} y2={20}/>
    <line x1={8.12} y1={8.12} x2={12} y2={12}/>
  </svg>;
}
function TrashIcon() {
  return <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/>
    <path d="M10 11v6M14 11v6M9 6V4h6v2"/>
  </svg>;
}
function MuteIcon() {
  return <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
    <line x1={23} y1={9} x2={17} y2={15}/><line x1={17} y1={9} x2={23} y2={15}/>
  </svg>;
}
function MagnetIcon() {
  return <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 15A6 6 0 0 0 18 15V4h-3v11a3 3 0 0 1-6 0V4H6v11z"/>
    <line x1={4} y1={4} x2={8} y2={4}/><line x1={16} y1={4} x2={20} y2={4}/>
  </svg>;
}
function LoopIcon() {
  return <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    <polyline points="17 1 21 5 17 9"/>
    <path d="M3 11V9a4 4 0 014-4h14"/>
    <polyline points="7 23 3 19 7 15"/>
    <path d="M21 13v2a4 4 0 01-4 4H3"/>
  </svg>;
}
