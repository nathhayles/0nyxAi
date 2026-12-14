// "Fade down under the voice, up between": volume keyframes for a music clip, built from where the voice-over
// clips sit. They are ordinary volume points ({ t: seconds from the music clip's own start, v: 0-100 % of the
// music's level }), so the editor draws them, the preview plays them and the export applies them the same way,
// and they can be dragged afterwards like any others.
export const DUCK_LEVELS = { subtle: 55, medium: 30, strong: 15 };

const round3 = (n) => Math.round(n * 1000) / 1000;

// Where each voice is heard on the timeline: [{ start, end }] in seconds.
export function voiceSpans(voiceClips) {
  return (voiceClips || [])
    .map((c) => {
      const start = Number(c?.startTime) || 0;
      const len = (Number(c?.trimEnd) || 0) - (Number(c?.trimStart) || 0);
      return { start, end: start + len };
    })
    .filter((s) => s.end - s.start > 0.01);
}

// spans: [{ start, end }] on the timeline; clipStart / clipLength: the music clip on the timeline.
// level: % of the music's level under a voice. ramp: seconds to fade down before a voice and up after it.
// Voices closer together than 2 x ramp (+ a beat) keep the music down between them, so it does not pump up and
// down across the 0.3 s of silence between two scenes. -> points, or null when no voice touches the clip.
export function duckPoints({ spans, clipStart = 0, clipLength, level = DUCK_LEVELS.medium, ramp = 0.3 }) {
  const L = Number(clipLength);
  if (!(L > 0)) return null;
  const mergeGap = 2 * ramp + 0.2;
  const local = (spans || [])
    .map((s) => ({ s: Math.max(0, s.start - clipStart), e: Math.min(L, s.end - clipStart) }))
    .filter((x) => x.e - x.s > 0.01)
    .sort((a, b) => a.s - b.s);
  if (!local.length) return null;
  const merged = [];
  for (const x of local) {
    const last = merged[merged.length - 1];
    if (last && x.s - last.e < mergeGap) last.e = Math.max(last.e, x.e); else merged.push({ ...x });
  }
  const pts = [];
  for (const { s, e } of merged) {
    if (s - ramp > 0) pts.push({ t: round3(s - ramp), v: 100 });
    pts.push({ t: round3(s), v: level }, { t: round3(e), v: level });
    if (e + ramp < L) pts.push({ t: round3(e + ramp), v: 100 });
  }
  if (pts[0].t > 0) pts.unshift({ t: 0, v: 100 });
  if (pts[pts.length - 1].t < L) pts.push({ t: round3(L), v: pts[pts.length - 1].v === level ? level : 100 });
  // the voice may run to the very end of the clip: hold the ducked level there instead of snapping back up
  return pts;
}
