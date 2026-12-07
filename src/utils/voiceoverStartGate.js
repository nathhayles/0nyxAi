// Editor preview: hold the playhead while a voiceover that should be playing
// right now hasn't loaded enough to play. Without this the preview clock kept
// running during the download, the sync loop then seeked the audio forward to
// catch up, and the first word (speech starts ~0.06-0.17 s into our TTS
// files) was skipped -- mostly on scene 1, whose file is requested only when
// playback starts. Pure (test/voiceoverStartGate.test.js).

// HTMLMediaElement.HAVE_ENOUGH_DATA: the browser expects to play through
// without stalling (HAVE_FUTURE_DATA, 3, still stalled on a slow link and
// the catch-up seek skipped the start again).
export const READY_TO_PLAY = 4;
export const MAX_HOLD_SECONDS = 2;
// Scene 1's voiceover starts 0.15 s in, so playback starting at 0 must
// already wait for it.
export const LOOKAHEAD_SECONDS = 0.5;

// clips: the voiceover track's clips (skip lip-synced scenes before calling).
// elementFor(clip) -> { readyState, failed } | undefined.
// Returns true while playback should wait.
export function shouldHoldForVoiceover({ clips, playhead, elementFor, heldSeconds }) {
  if (heldSeconds >= MAX_HOLD_SECONDS) return false;
  return (clips || []).some((clip) => {
    if (!clip?.src) return false;
    const len = (clip.trimEnd ?? 0) - (clip.trimStart ?? 0);
    // In range now, or starting within LOOKAHEAD_SECONDS.
    if (!(playhead >= clip.startTime - LOOKAHEAD_SECONDS && playhead < clip.startTime + len)) return false;
    const el = elementFor(clip);
    if (!el || el.failed) return false;
    return el.readyState < READY_TO_PLAY;
  });
}
