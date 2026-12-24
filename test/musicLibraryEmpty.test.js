// Run with: npm test
// The built-in music library can now be empty. "Empty" means an unfiltered request returned nothing; a search or filter with no
// hits keeps the normal "No tracks found". Both pickers (Music Studio's Library tab, Branding > Music) show a clear empty state.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isUnfilteredLibraryRequest, libraryIsEmpty, LIBRARY_EMPTY_TITLE, BRAND_LIBRARY_EMPTY } from "../src/utils/musicLibraryState.js";

const read = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("only an unfiltered request counts as the whole library being empty", () => {
  assert.equal(isUnfilteredLibraryRequest({}), true);
  assert.equal(isUnfilteredLibraryRequest({ q: "  ", mood: "all", genre: "all" }), true);
  assert.equal(isUnfilteredLibraryRequest({ q: "pop" }), false);
  assert.equal(isUnfilteredLibraryRequest({ mood: "calm" }), false);
  assert.equal(isUnfilteredLibraryRequest({ genre: "upbeat" }), false);
  assert.equal(libraryIsEmpty({}, 0), true);
  assert.equal(libraryIsEmpty({}, 3), false);
  assert.equal(libraryIsEmpty({ q: "zzz" }, 0), false, "a search with no hits is not an empty library");
});

test("Music Studio's Library tab: empty state with three ways forward, normal view when there are tracks", () => {
  const src = read("src/pages/Music.jsx");
  assert.match(src, /libraryIsEmpty\(\{ q, mood, genre \}, list\.length\)/);
  assert.match(src, /tab === "library" && libEmpty && !libLoading && !libError/);
  assert.match(src, /tab === "library" && !\(libEmpty && !libLoading && !libError\)/);
  for (const key of ["generate", "rapper", "saved"]) assert.ok(src.includes(`["${key}",`), key);
  assert.ok(LIBRARY_EMPTY_TITLE.length > 10);
});

test("Branding > Music: no dead search box when empty, and a clear message with a link", () => {
  const src = read("src/components/BrandingPanel.jsx");
  assert.match(src, /\(tracksLoading \|\| stockTracks\.length > 0\) && \(/);
  assert.match(src, /stockTracks\.length === 0/);
  assert.match(src, /BRAND_LIBRARY_EMPTY/);
  assert.ok(BRAND_LIBRARY_EMPTY.length > 10);
});
