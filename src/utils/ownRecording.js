// A user's own voice recording as a scene's voice-over (Voice Over panel upload, or a recording dropped on the
// voice-over track over a scene). Pure; tested in test/ownRecording.test.js.
import { voiceoverReplacedChanges } from "./lipSyncState.js";
import { voiceFitDuration, isImageScene } from "./voiceGap.js";
import { isAudio } from "./mediaType.js";

export const OWN_RECORDING_MAX_SECONDS = 600;          // a scene is at most 10 minutes in the export (RENDER_LIMITS.maxSceneSeconds)
export const OWN_RECORDING_MAX_BYTES = 100 * 1024 * 1024;

// -> an error message to show, or null when the recording can be used
export function checkOwnRecording({ type = "", name = "", size = 0, duration = 0 }) {
  if (!(String(type).startsWith("audio/") || (!String(type).startsWith("video/") && !String(type).startsWith("image/") && isAudio(name)))) return "That isn't an audio file. Use an MP3, WAV, M4A, OGG or AAC recording.";
  if (!(size > 0)) return "That file is empty.";
  if (size > OWN_RECORDING_MAX_BYTES) return `That recording is over ${OWN_RECORDING_MAX_BYTES / 1048576} MB.`;
  if (!(duration > 0)) return "Couldn't read that recording's length. Try another format (MP3 or WAV).";
  if (duration > OWN_RECORDING_MAX_SECONDS) return `Recordings can be at most ${OWN_RECORDING_MAX_SECONDS / 60} minutes.`;
  return null;
}

// What to merge into a scene when its voice-over becomes the user's own recording: the same fields a generated
// voice sets (useVoiceoverEngine), the old voice's word timings dropped, a lip-sync unlocked, and the scene fitted
// to the recording (voice + 0.3 s, or the whole video when it is longer: utils/voiceGap.js).
export function ownRecordingChanges(scene, { url, duration, name }) {
  const fit = voiceFitDuration({ voiceoverDuration: duration, mediaDuration: isImageScene(scene) ? null : scene?.sourceDuration });
  return {
    voiceoverUrl: url,
    voiceover: url,
    voiceoverStale: false,
    voiceoverSourceText: scene?.narration || "",
    voiceoverDuration: duration,
    voiceoverVoiceId: null,
    voiceoverVoiceName: name || "Your recording",
    voiceoverTier: "own",
    voiceoverVoice: null,
    voiceoverProvider: "upload",
    voiceoverSegments: null,
    word_timestamps: null,
    lipSynced: false,
    ...voiceoverReplacedChanges(scene, url),
    duration: fit,
    trimEnd: fit,
  };
}

// Applies a recording to a scene and, when the scene has narration, asks for word timings so karaoke captions
// follow the recording (best effort: without them the captions fall back to the full text, as for any voice
// without timings). `fetchWords(url, narration)` -> [{word,start,end}] | null. Returns the changes applied.
export async function applyOwnRecording({ scene, url, duration, name, setScenes, fetchWords, onSave }) {
  const changes = ownRecordingChanges(scene, { url, duration, name });
  setScenes((prev) => prev.map((s) => (String(s.id) === String(scene.id) ? { ...s, ...changes } : s)));
  if (String(scene.narration || "").trim() && fetchWords) {
    try {
      const words = await fetchWords(url, scene.narration);
      if (Array.isArray(words) && words.length) {
        // only if the scene still has this recording (the user may have changed it meanwhile)
        setScenes((prev) => prev.map((s) => (String(s.id) === String(scene.id) && s.voiceoverUrl === url ? { ...s, word_timestamps: words } : s)));
      }
    } catch { /* captions fall back to the full text */ }
  }
  onSave?.();
  return changes;
}
