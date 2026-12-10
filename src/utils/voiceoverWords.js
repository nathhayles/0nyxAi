// Voice Over panel: what the apply step writes for each scene it voiced.
// Pure; tested in test/voiceoverWords.test.js.

// Word timings that came back with a /api/tts/generate-batch result
// (backend lib/wordTimings.js: Google Standard/WaveNet voices), or null.
// Only a complete, well-formed list counts; anything else falls back to
// POST /api/tts/transcribe-words, as before.
export function batchWordTimings(item) {
  const words = item?.words;
  if (!Array.isArray(words) || !words.length) return null;
  const ok = words.every((w, i) => w && typeof w.word === "string"
    && Number.isFinite(w.start) && Number.isFinite(w.end) && w.end >= w.start
    && (i === 0 || w.start >= words[i - 1].start));
  return ok ? words.map((w) => ({ word: w.word, start: w.start, end: w.end })) : null;
}

// Results that still need transcribe-words: a voiceover with no timings.
export function needsTranscribeWords(item) {
  return Boolean(item?.url) && !batchWordTimings(item);
}

// voiceoverVoice / voiceoverProvider for a scene the panel just voiced.
// They used to keep whatever the scene was created with, so a re-voiced
// scene still said e.g. openai/"nova". With tagged character voices the
// scene has several voices, so neither is set.
export function appliedVoiceFields({ voiceId, provider, manualVoiceOverridden }) {
  if (manualVoiceOverridden) return { voiceoverVoice: null, voiceoverProvider: null };
  return { voiceoverVoice: voiceId || null, voiceoverProvider: provider || null };
}
