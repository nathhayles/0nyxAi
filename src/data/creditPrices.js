// Credit prices shown in the UI for charges that have no price endpoint.
// Where there is one (/api/music/cost, /api/viral-hooks/cost, the model and
// presenter quotes), read it instead. Backend sources:
export const DOWNLOAD_PER_MINUTE = 1;          // routes/render.js
export const ANALYSE_SCRIPT = 4;               // routes/analyse.js runAnalyseScript
export const MUSIC_PER_SONG = 15;              // routes/music.js MUSIC_CREDITS
export const PREMIUM_VOICE_PER_100_CHARS = 1.5; // lib/ttsCharge.js PREMIUM_TTS_RATE
export const AVATAR_PER_MINUTE = 200;          // routes/heygen.js CREDIT_COSTS
export const AVATAR_IV_PER_MINUTE = 600;       // routes/heygen.js CREDIT_COSTS
export const TRANSLATION_PER_MINUTE = 300;     // routes/heygen.js CREDIT_COSTS
export const STEMS_PER_MINUTE = 8;             // routes/fadr.js FADR_CREDITS
// Cheapest minimum scene price among the picker's models (Seedance 1 Pro, 2s):
// routes/kling.js getSceneCost. The Pricing page is public, so it can't ask.
export const AI_SCENE_FROM = 8;
