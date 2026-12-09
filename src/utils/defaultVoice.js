// The voice new reels and the VoiceOver panel start with. Was OpenAI
// "alloy"; OpenAI shuts down its speech models on 2027-01-06, so the
// default is the free Google WaveNet voice the server already uses for
// automatic voiceovers (backend lib/openaiVoiceMap.js maps alloy to it too,
// so reels saved with "alloy" sound the same when regenerated).
export const DEFAULT_VOICE = Object.freeze({
  voiceId: "en-US-Wavenet-C",
  voiceName: "en-US-Wavenet-C",
  voiceProvider: "google",
});
