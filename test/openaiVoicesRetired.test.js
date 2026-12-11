// Run with: npm test
//
// OpenAI shuts down its speech models on 2027-01-06; the backend now makes
// OpenAI voices with Google (backend lib/openaiVoiceMap.js). The frontend no
// longer offers OpenAI voices, defaults new reels and the VoiceOver panel to
// Google en-US-Wavenet-C, and its standard tiers (VoiceOver, Brand,
// Characters) are Google. Saved scenes labelled openai keep their stored
// voiceoverUrl, which is all playback reads.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_VOICE } from "../src/utils/defaultVoice.js";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const read = (p) => fs.readFileSync(path.join(src, p), "utf8");

// Every file that lists, defaults to or falls back to a TTS voice/provider.
const PICKERS = [
  "hooks/useVoiceoverEngine.js", "components/VoiceOverPanel.jsx", "components/BrandingPanel.jsx",
  "pages/Characters.jsx", "pages/Create.jsx", "lib/createStoryboard.js",
];
const OPENAI_VOICES = ["alloy", "echo", "fable", "onyx", "nova", "shimmer", "ash", "coral", "sage", "ballad", "verse", "marin", "cedar"];

test("default voice: free Google WaveNet C", () => {
  assert.deepEqual({ ...DEFAULT_VOICE }, { voiceId: "en-US-Wavenet-C", voiceName: "en-US-Wavenet-C", voiceProvider: "google" });
  assert.ok(Object.isFrozen(DEFAULT_VOICE));
});

test("no picker offers, defaults to or falls back to OpenAI", () => {
  for (const f of PICKERS) {
    const s = read(f);
    assert.doesNotMatch(s, /["']openai["']/, `${f} still names the openai provider`);
    for (const v of OPENAI_VOICES) assert.doesNotMatch(s, new RegExp(`(id|voiceId|useState)\\s*[:(]\\s*["']${v}["']`), `${f} still uses OpenAI voice ${v}`);
  }
});

test("the three former alloy defaults use DEFAULT_VOICE", () => {
  assert.match(read("pages/Create.jsx"), /import \{ DEFAULT_VOICE \} from "\.\.\/utils\/defaultVoice\.js"/);
  assert.match(read("pages/Create.jsx"), /\.\.\.DEFAULT_VOICE/);
  assert.match(read("lib/createStoryboard.js"), /\.\.\.DEFAULT_VOICE/);
  assert.match(read("components/VoiceOverPanel.jsx"), /useState\(DEFAULT_VOICE\.voiceId\)/);
});

test("standard tiers load the Google catalog", () => {
  assert.match(read("components/BrandingPanel.jsx"), /provider=\$\{tier === "premium" \? "elevenlabs" : "google"\}/);
  assert.match(read("pages/Characters.jsx"), /tier === "premium" \? "elevenlabs" : "google"/);
  assert.match(read("hooks/useVoiceoverEngine.js"), /export const STANDARD_VOICES = \[\];/);
});

test("playback of a saved scene reads only its stored voiceoverUrl, never its provider", () => {
  // nothing outside the voice pickers branches on a scene's saved provider
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.(jsx?|mjs)$/.test(e.name) ? [path.join(d, e.name)] : []));
  const hits = walk(src).filter((f) => /voice(over)?Provider\s*===\s*["']openai["']/.test(fs.readFileSync(f, "utf8")));
  assert.deepEqual(hits, []);
});

test("Account no longer says OpenAI TTS", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../src/pages/Account.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /OpenAI TTS/);
});
