// Run with: npm test
// Voice search matches whole words or the start of a word, so "male" finds male voices and not "female" ones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesVoiceSearch } from "../src/utils/voiceSearch.js";

test('"male" does not match "female"', () => {
  assert.equal(matchesVoiceSearch("Aria female american premium", "male"), false);
  assert.equal(matchesVoiceSearch("Brian male british premium", "male"), true);
  assert.equal(matchesVoiceSearch("Aria female american", "female"), true);
  assert.equal(matchesVoiceSearch("Aria female american", "fem"), true, "the start of a word");
  assert.equal(matchesVoiceSearch("Aria female american", "emale"), false, "the middle of a word");
});

test("every word must match; case and accents are ignored; empty search matches everything", () => {
  assert.equal(matchesVoiceSearch("Adán male spanish warm", "ADAN male"), true);
  assert.equal(matchesVoiceSearch("Adán male spanish warm", "male brit"), false);
  assert.equal(matchesVoiceSearch("Adán male spanish warm", "  "), true);
  assert.equal(matchesVoiceSearch("Adán male spanish warm", ""), true);
  assert.equal(matchesVoiceSearch("en-US-Chirp3-HD-Aoede female", "chirp3"), true);
  assert.equal(matchesVoiceSearch("en-US-Chirp3-HD-Aoede female", "hd"), true);
});
