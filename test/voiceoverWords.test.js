// Run with: npm test
//
// Voice Over panel apply step (src/utils/voiceoverWords.js,
// src/hooks/useVoiceoverEngine.js):
//   - word timings that come back with /api/tts/generate-batch (Google
//     Standard/WaveNet) are used directly; transcribe-words is only asked
//     for voiceovers without them;
//   - voiceoverVoice / voiceoverProvider follow the applied voice, and the
//     "(now Google ...)" label (savedOpenAiVoiceLabel) goes by
//     voiceoverVoiceId, so a re-voiced old OpenAI scene isn't mislabelled.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { batchWordTimings, needsTranscribeWords, appliedVoiceFields, transcribeWordsBody, TRANSCRIBE_TEXT_MAX } from "../src/utils/voiceoverWords.js";
import { savedOpenAiVoiceLabel } from "../src/utils/openaiVoiceMap.js";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const WORDS = [{ word: "Fresh", start: 0.015, end: 0.34 }, { word: "coffee.", start: 0.34, end: 1.2 }];

test("batch words: a complete list is used as is", () => {
  assert.deepEqual(batchWordTimings({ url: "u", words: WORDS }), WORDS);
  assert.deepEqual(batchWordTimings({ url: "u", words: WORDS.map((w) => ({ ...w, extra: 1 })) }), WORDS);
});

test("batch words: missing, empty or malformed -> null", () => {
  for (const words of [undefined, null, [], "x", [{ word: "a", start: 0 }], [{ word: "a", start: 1, end: 0.5 }], [{ word: 1, start: 0, end: 1 }],
    [{ word: "a", start: 0.5, end: 1 }, { word: "b", start: 0.2, end: 1.2 }]]) {
    assert.equal(batchWordTimings({ url: "u", words }), null, JSON.stringify(words));
  }
});

test("transcribe-words is asked only for voiceovers that came without words", () => {
  assert.equal(needsTranscribeWords({ url: "u", words: WORDS }), false);
  assert.equal(needsTranscribeWords({ url: "u", words: null }), true);   // Chirp3-HD, ElevenLabs, ...
  assert.equal(needsTranscribeWords({ url: "u" }), true);                // an older backend
  assert.equal(needsTranscribeWords({ words: WORDS }), false);           // no voiceover at all
  assert.equal(needsTranscribeWords(null), false);
});

test("applied voice fields follow the voice used; none with tagged character voices", () => {
  assert.deepEqual(appliedVoiceFields({ voiceId: "en-US-Wavenet-C", provider: "google" }), { voiceoverVoice: "en-US-Wavenet-C", voiceoverProvider: "google" });
  assert.deepEqual(appliedVoiceFields({ voiceId: "abcdefghijklmnopqrst", provider: "elevenlabs" }), { voiceoverVoice: "abcdefghijklmnopqrst", voiceoverProvider: "elevenlabs" });
  assert.deepEqual(appliedVoiceFields({ voiceId: "en-US-Wavenet-C", provider: "google", manualVoiceOverridden: true }), { voiceoverVoice: null, voiceoverProvider: null });
});

test("label: an old OpenAI scene still shows '(now Google ...)'", () => {
  assert.equal(savedOpenAiVoiceLabel({ voiceoverProvider: "openai", voiceoverVoice: "nova", narration: "Hello there, friends." }), "Nova (now Google en-US-Wavenet-F)");
  assert.equal(savedOpenAiVoiceLabel({ voiceoverProvider: "openai", voiceoverVoiceId: "nova", voiceoverVoiceName: "Nova" }), "Nova (now Google en-US-Wavenet-F)");
});

test("label: a re-voiced old OpenAI scene is NOT labelled with its stale creation-time voice", () => {
  // what rows looked like before this fix: panel wrote only voiceoverVoiceId
  const stale = { voiceoverProvider: "openai", voiceoverVoice: "nova", voiceoverVoiceId: "abcdefghijklmnopqrst", voiceoverVoiceName: "Rachel" };
  assert.equal(savedOpenAiVoiceLabel(stale), null);
  assert.equal(savedOpenAiVoiceLabel({ ...stale, voiceoverVoiceId: "en-US-Chirp3-HD-Charon" }), null);
  // and after this fix the panel also rewrites the stale fields
  assert.equal(savedOpenAiVoiceLabel({ ...stale, ...appliedVoiceFields({ voiceId: "en-US-Wavenet-C", provider: "google" }), voiceoverVoiceId: "en-US-Wavenet-C" }), null);
});

test("the panel applies batch words and voice fields, and filters transcribe-words with needsTranscribeWords", () => {
  const hook = fs.readFileSync(path.join(src, "hooks/useVoiceoverEngine.js"), "utf8");
  assert.match(hook, /import \{ batchWordTimings, needsTranscribeWords, appliedVoiceFields(, transcribeWordsBody)? \} from "\.\.\/utils\/voiceoverWords\.js"/);
  assert.match(hook, /\.\.\.appliedVoiceFields\(\{ voiceId, provider: backendProvider, manualVoiceOverridden: match\.manualVoiceOverridden \}\)/);
  assert.match(hook, /\.\.\.\(batchWordTimings\(match\) \? \{ word_timestamps: batchWordTimings\(match\) \} : \{\}\)/);
  assert.match(hook, /data\.results\s*\.filter\(needsTranscribeWords\)\s*\.forEach/);
  assert.doesNotMatch(hook, /\.filter\(item => item\?\.url\)\s*\.forEach\(async \(item\) => \{\s*const idx/);
});

test("transcribe-words body: the voiced narration, speaker tags stripped, whitespace collapsed", () => {
  assert.deepEqual(transcribeWordsBody("https://r2/tts/a.mp3", "@Ana: A $40K earner.  @Ben:\n Here's   why."), { voiceoverUrl: "https://r2/tts/a.mp3", text: "A $40K earner. Here's why." });
});

test("transcribe-words body: no text when there is none, or it's over the backend's limit", () => {
  assert.deepEqual(transcribeWordsBody("u", ""), { voiceoverUrl: "u" });
  assert.deepEqual(transcribeWordsBody("u", undefined), { voiceoverUrl: "u" });
  assert.deepEqual(transcribeWordsBody("u", "@Ana: "), { voiceoverUrl: "u" });
  assert.deepEqual(transcribeWordsBody("u", "x".repeat(TRANSCRIBE_TEXT_MAX + 1)), { voiceoverUrl: "u" });
  assert.equal(transcribeWordsBody("u", "x".repeat(TRANSCRIBE_TEXT_MAX)).text.length, TRANSCRIBE_TEXT_MAX);
});

test("the panel sends that body, built from the same item text it sent to generate-batch; errors still fall back quietly", () => {
  const hook = fs.readFileSync(path.join(src, "hooks/useVoiceoverEngine.js"), "utf8");
  assert.match(hook, /body: JSON\.stringify\(transcribeWordsBody\(item\.url, items\.find\(\(it\) => it\.sceneIndex === idx\)\?\.text\)\)/);
  assert.match(hook, /text: normalizeNarrationText\(scenes\[index\]\?\.narration \|\| ""\)/);
  // a 400/429 body has no words: nothing is applied, no toast, just a console warning on a throw
  const start = hook.indexOf("fetch('/api/tts/transcribe-words'");
  const loop = hook.slice(start, hook.indexOf("[karaoke] transcribe-words failed", start));
  assert.ok(start > 0 && loop.length > 100);
  assert.match(loop, /if \(twData\.words\?\.length\)/);
  assert.doesNotMatch(loop, /toast|setStatus|setError/);
});
