// Silence between voice-over blocks. A voice starts VOICEOVER_OFFSET (0.15 s)
// into its scene, so a scene of voice + 0.3 s leaves 0.15 s after the voice
// plus 0.15 s before the next one: 0.3 s of silence in all. (It was voice
// + 1.5 s, about 1.5 s of silence.) Pure, unit-tested in test/voiceGap.test.js.
export const VOICE_SILENCE = 0.3;
const round3 = (n) => Math.round(n * 1000) / 1000;
const EPS = 0.05;

export const sceneLengthForVoice = (voiceoverDuration) => round3(Number(voiceoverDuration) + VOICE_SILENCE);

// Length for a scene whose voice just became known. A video longer than the
// voice keeps its whole length (its footage is never cut to the voice);
// anything else is voice + 0.3 s.
export function voiceFitDuration({ voiceoverDuration, mediaDuration = null }) {
  const target = sceneLengthForVoice(voiceoverDuration);
  const media = Number(mediaDuration);
  return Number.isFinite(media) && media > target + EPS ? round3(media) : target;
}

// How long the footage a scene plays is, for voiceFitDuration. The recorded file length (sourceDuration) when the scene
// has one. A video scene that never recorded it (a reel built outside the editor, an older scene) falls back to the length
// it already has, so a new voice shorter than the video does not cut the video down to voice + 0.3 s. A still is null.
export function sceneFootageLength(sc) {
  if (!sc || isImageScene(sc)) return null;
  const file = Number(sc.sourceDuration);
  if (Number.isFinite(file) && file > 0) {
    // A trimmed video plays only part of its file, so a new voice-over must not stretch it back to the whole file.
    // Fitting to a voice never ends a video early, so an end point well inside the file is a trim.
    if (sc.mediaType === "video") {
      const trimStart = Number(sc.trimStart) || 0;
      const trimEnd = Number(sc.trimEnd);
      const end = trimEnd > 0 && trimEnd < file - 0.5 ? trimEnd : file;
      if (end > trimStart) return end - trimStart;
    }
    return file;
  }
  const dur = Number(sc.duration);
  return sc.mediaType === "video" && Number.isFinite(dur) && dur > 0 ? dur : null;
}

// "Tighten gaps" on an existing reel. One item per scene:
//   { sceneId, clipCount, duration, voiceoverDuration, mediaType, mediaDuration }
// A scene is shortened to voice + 0.3 s only when that cuts nothing but held
// frames or stills. A video longer than its voice (or of unknown length) is
// left as it is, and so is a scene split into several blocks.
// -> { changes: [{ sceneId, duration }], skipped: [{ sceneId, reason }], savedSeconds }
export function planTightenGaps(items) {
  const changes = [];
  const skipped = [];
  let savedSeconds = 0;
  for (const it of items || []) {
    const vo = Number(it.voiceoverDuration);
    const target = sceneLengthForVoice(vo);
    const skip = (reason) => skipped.push({ sceneId: it.sceneId, reason });
    if (!(vo > 0)) { skip("no voice"); continue; }
    if ((it.clipCount || 1) > 1) { skip("split into several blocks"); continue; }
    if (it.mediaType === "video") {
      const media = Number(it.mediaDuration);
      if (!Number.isFinite(media) || media <= 0) { skip("video length unknown"); continue; }
      if (media > target + EPS) { skip("video longer than voice"); continue; }
    }
    if (Number(it.duration) <= target + EPS) { skip("already tight"); continue; }
    changes.push({ sceneId: it.sceneId, duration: target });
    savedSeconds += Number(it.duration) - target;
  }
  return { changes, skipped, savedSeconds: round3(savedSeconds) };
}

// The editor's scenes record their kind in `mediaType`; `type` is the export's name for it.
export const isImageScene = (sc) => sc?.mediaType === "image" || sc?.type === "image";

// How long a scene's block is when the timeline is built from scenes
// (importFromScenes). One number, and the clip's played span (trimEnd -
// trimStart), its `duration` and where the next block starts are all it.
// That span is also what the export is sent and billed on, so the timeline
// and the export agree.
//   no voice: the span the scene plays (its trims), else its stored duration
//   voice:    voice + 0.3 s, but never shorter than the footage the scene
//             plays: the trimmed span, else the recorded file length
//             (sourceDuration). A video longer than its voice is not cut, and
//             a still (or a video whose length is not recorded) is voice + 0.3.
export function importedSceneLength(sc) {
  const rawDur = Number(sc?.duration) || 3;
  const vo = Number(sc?.voiceoverDuration) || 0;
  const trimStart = Number(sc?.trimStart) || 0;
  const trimEnd = Number(sc?.trimEnd) > 0 ? Number(sc.trimEnd) : null;
  const played = trimEnd !== null ? Math.max(0, trimEnd - trimStart) : null;
  if (!(vo > 0)) return round3(played ?? rawDur);
  let footage = null;
  if (!isImageScene(sc)) {
    const file = Number(sc?.sourceDuration);
    footage = played ?? (Number.isFinite(file) && file > 0 ? Math.max(0, file - trimStart) : null);
  }
  return voiceFitDuration({ voiceoverDuration: vo, mediaDuration: footage });
}

// After import, for a video whose length the scene did not record: the file's
// real length (read from its metadata in the browser) may be longer than the
// block that was built. -> { duration, sourceDuration } to grow the block to
// the full video, or null (not longer, unreadable, still, or trimmed by the
// user: a trimmed scene is never grown).
// Stock footage picked for the user (PPT, audio, campaign reels) is background:
// those clips often run 20-60 s, so the scene is never stretched to fit one.
export function planLengthFromProbe(sc, probedSeconds, currentSpan) {
  const probed = Number(probedSeconds);
  if (isImageScene(sc) || !Number.isFinite(probed) || probed <= 0) return null;
  if (/\/\/[^/]*\bpexels\.com\//.test(sc?.mediaUrl || sc?.url || "")) return null;
  if (Number(sc?.trimEnd) > 0) return null;
  if (Number(sc?.sourceDuration) > 0) return null; // known at import already
  const next = importedSceneLength({ ...sc, sourceDuration: probed });
  return next > Number(currentSpan) + EPS ? { duration: next, sourceDuration: probed } : null;
}
