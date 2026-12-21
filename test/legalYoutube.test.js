// YouTube API Services verification: the privacy page must carry the wording
// Google requires, and the terms page must point at the YouTube Terms.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const privacy = read("../src/pages/PrivacyPage.jsx");
const terms = read("../src/pages/TermsPage.jsx");
const flat = (s) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");

test("privacy: says it uses YouTube API Services and links Google's privacy policy and YouTube's terms", () => {
  assert.match(privacy, /uses YouTube API Services/);
  assert.match(privacy, /href="http:\/\/www\.google\.com\/policies\/privacy"/);
  assert.match(privacy, /href="https:\/\/www\.youtube\.com\/t\/terms"/);
});

test("privacy: links Google's revoke-access page and a contact address", () => {
  assert.match(privacy, /https:\/\/security\.google\.com\/settings\/security\/permissions/);
  assert.match(privacy, /privacy@onyx-reelz\.com/);
});

test("privacy: contains the exact Limited Use sentence", () => {
  assert.ok(flat(privacy).includes("Onyx Reelz's use and transfer to any other app of information received from Google APIs will adhere to Google API Services User Data Policy, including the Limited Use requirements."));
});

test("privacy: names the one scope and does not claim readonly is requested", () => {
  assert.match(privacy, /<code>youtube\.upload<\/code>/);
  assert.doesNotMatch(flat(privacy), /we (ask|request)[^.]*youtube\.readonly/i);
});

test("privacy: Google/YouTube is listed under data sharing", () => {
  assert.match(privacy, /<strong>Google \/ YouTube:<\/strong>/);
});

test("terms: using YouTube publishing means agreeing to the YouTube Terms of Service", () => {
  assert.match(terms, /YouTube publishing[^]*?href="https:\/\/www\.youtube\.com\/t\/terms"/);
  assert.match(flat(terms), /also agreeing to be bound by the YouTube Terms of Service/);
});
