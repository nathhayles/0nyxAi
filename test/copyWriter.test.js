import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { splitOpening, applyOpening, hooksBody, captionBody, requestCopy, sceneContext, projectContext, hashtagsFromText, hashtagsToText, createRequestGate, isCopyPlatform, narrationOpeningRequest, applyNarrationHook } from "../src/utils/copyWriter.js";

// ── the opening line of a script ─────────────────────────────────────────────
test("opening = the first line when it has no full stop", () => {
  const s = "Here is the hook line\nSecond line goes on.\nThird.";
  assert.equal(splitOpening(s).opening, "Here is the hook line");
});
test("opening = the first sentence of a single-line script", () => {
  assert.equal(splitOpening("Make espresso at home. Use fresh beans. Tamp firmly.").opening, "Make espresso at home.");
});
test("a decimal or a missing full stop does not cut the opening short", () => {
  assert.equal(splitOpening("It costs 3.5 dollars a cup! Wow.").opening, "It costs 3.5 dollars a cup!");
  assert.equal(splitOpening("No punctuation at all here").opening, "No punctuation at all here");
});
test("an @Name: label stays inside the opening", () => {
  assert.equal(splitOpening("@Maya: Here is the secret. Next part.").opening, "@Maya: Here is the secret.");
});
test("leading blank lines and spaces are skipped, and kept when the opening is replaced", () => {
  const s = "\n  First line here\nrest";
  assert.equal(splitOpening(s).opening, "First line here");
  assert.equal(applyOpening(s, "NEW"), "\n  NEW\nrest");
});
test("applyOpening replaces only the opening; everything after it is untouched, byte for byte", () => {
  const s = "Make espresso at home.  Use fresh beans.\n\nTamp firmly.";
  assert.equal(applyOpening(s, "Your espresso is bitter for one reason."), "Your espresso is bitter for one reason.  Use fresh beans.\n\nTamp firmly.");
});
test("an empty script has no opening and is returned unchanged", () => {
  assert.equal(splitOpening("   ").opening, "");
  assert.equal(applyOpening("   ", "NEW"), "   ");
});

// ── request bodies ───────────────────────────────────────────────────────────
test("editor: the hook is for the OPENING SENTENCE of scene 1; the rest of the scene and the other scenes are context", () => {
  const scenes = [{ id: 1, narration: "First hook sentence. Then the details of scene one." }, { id: 2, narration: "Scene two text" }, { id: 3, narration: "" }, { id: 4, narration: "Scene four" }];
  assert.deepEqual(narrationOpeningRequest(scenes, 0, "tiktok"),
    { script: "First hook sentence.", mode: "opening", platform: "tiktok", context: "Then the details of scene one. Scene two text Scene four" });
});
test("editor: a pick replaces only that sentence; the rest of the narration is byte-for-byte unchanged", () => {
  const narration = "First hook sentence.  Then the details of scene one.\n\nMore. @Maya: later line.";
  assert.equal(applyNarrationHook(narration, "A better opening."), "A better opening.  Then the details of scene one.\n\nMore. @Maya: later line.");
});
test("editor: a one-sentence narration is replaced whole", () => {
  assert.equal(applyNarrationHook("Only one sentence here", "New."), "New.");
});
test("editor: narration with a leading @Name: label keeps the label in the opening it sends", () => {
  const r = narrationOpeningRequest([{ narration: "@Maya: Here is the secret. Rest." }], 0, "general");
  assert.equal(r.script, "@Maya: Here is the secret.");
  assert.equal(r.context, "Rest.");
});

test("hooks body for the Create box (opening mode)", () => {
  const b = hooksBody({ script: "Make espresso.", mode: "opening", context: "Use fresh beans." });
  assert.equal(b.mode, "opening");
  assert.equal(b.platform, "general");
});
test("caption body uses the project's title and every scene's narration", () => {
  const project = { title: "Espresso", scenes: [{ narration: "One." }, { narration: "" }, { narration: "Two." }] };
  assert.equal(projectContext(project), "One. Two.");
  assert.deepEqual(captionBody({ platform: "instagram", project }), { platform: "instagram", title: "Espresso", context: "One. Two." });
});
test("an untitled reel sends no title (the app names them 'Untitled Reel' or 'Untitled Project')", () => {
  assert.equal(captionBody({ platform: "tiktok", project: { title: "Untitled Reel", scenes: [] } }).title, "");
  assert.equal(captionBody({ platform: "tiktok", project: { title: "Untitled Project", narration: "x" } }).title, "");
  assert.equal(captionBody({ platform: "tiktok", project: { title: " Espresso " } }).title, "Espresso");
});
test("the Publish list sends `narration` (one string) rather than scenes; that is what the caption writer reads", () => {
  assert.equal(projectContext({ title: "T", narration: "One. Two." }), "One. Two.");
  assert.equal(projectContext({ narration: "From list", scenes: [{ narration: "ignored" }] }), "From list");
  assert.equal(projectContext({ title: "T" }), "");
  assert.equal(projectContext(null), "");
});

// ── latest-request-wins gate (a reply for an old reel/platform must never land on a new one) ──
test("a reply is accepted only while its request is still the current one", () => {
  const gate = createRequestGate();
  const a = gate.next();
  assert.equal(gate.isCurrent(a), true);
  const b = gate.next();
  assert.equal(gate.isCurrent(a), false);
  assert.equal(gate.isCurrent(b), true);
});
test("reset() makes any request in flight stale, and a request started afterwards current", () => {
  const gate = createRequestGate();
  const inFlight = gate.next();
  gate.reset();
  assert.equal(gate.isCurrent(inFlight), false);
  assert.equal(gate.isCurrent(gate.next()), true);
});
test("only the four platforms the server writes for are accepted", () => {
  for (const p of ["instagram", "tiktok", "linkedin", "youtube"]) assert.equal(isCopyPlatform(p), true);
  for (const p of ["facebook", "x", "", undefined, null, "Instagram"]) assert.equal(isCopyPlatform(p), false);
});

// ── hashtags as text ─────────────────────────────────────────────────────────
test("hashtags round-trip between the list and the input box", () => {
  assert.equal(hashtagsToText(["#a", "#b"]), "#a #b");
  assert.deepEqual(hashtagsFromText("#a  #b #c"), ["#a", "#b", "#c"]);
  assert.deepEqual(hashtagsFromText(""), []);
});

// ── talking to the server ────────────────────────────────────────────────────
const reply = (status, body) => async () => ({ ok: status < 400, status, json: async () => body });

test("a good reply is returned as data, with the auth header and JSON body sent", async () => {
  let sent;
  const f = async (url, init) => { sent = { url, init }; return reply(200, { hooks: [1, 2, 3] })(); };
  const r = await requestCopy("hooks", { script: "x" }, { fetchFn: f, getHeaders: async () => ({ Authorization: "Bearer t" }) });
  assert.deepEqual(r, { ok: true, data: { hooks: [1, 2, 3] } });
  assert.equal(sent.url, "/api/copy/hooks");
  assert.equal(sent.init.method, "POST");
  assert.equal(sent.init.headers.Authorization, "Bearer t");
  assert.equal(sent.init.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(sent.init.body), { script: "x" });
});
test("out of credits gives the shared credits message, not a bare error", async () => {
  const r = await requestCopy("hooks", {}, { fetchFn: reply(402, { error: "Insufficient credits", code: "INSUFFICIENT_CREDITS", required: 1 }), getHeaders: async () => ({}) });
  assert.equal(r.ok, false);
  assert.match(r.error, /credit/i);
});
test("a server error shows the server's own sentence (it says the credit was refunded)", async () => {
  const r = await requestCopy("caption", {}, { fetchFn: reply(500, { error: "Couldn't write this one. Your credit has been refunded. Please try again." }), getHeaders: async () => ({}) });
  assert.match(r.error, /refunded/);
});
test("a dropped connection is an error, not a crash", async () => {
  const r = await requestCopy("hooks", {}, { fetchFn: async () => { throw new Error("network down"); }, getHeaders: async () => ({}) });
  assert.equal(r.ok, false);
  assert.match(r.error, /connection|network|try again/i);
});

// ── wiring (source guards) ───────────────────────────────────────────────────
const read = (p) => readFile(new URL(p, import.meta.url), "utf8");

test("the editor's scene 1 gets the hook button; the pick goes through updateField (which flags the voiceover)", async () => {
  const src = await read("../src/components/StoryboardPanel.jsx");
  assert.match(src, /import HookPicker from "\.\/HookPicker\.jsx"/);
  assert.match(src, /index === 0/);
  assert.match(src, /updateField\(sc\.id, "narration", applyNarrationHook\(sc\.narration \|\| "", text\)\)/);
  assert.doesNotMatch(src, /mode="scene"/);
});
test("Create's script box gets the hook button and a pick replaces only the opening", async () => {
  const src = await read("../src/pages/Create.jsx");
  assert.match(src, /import HookPicker from "\.\.\/components\/HookPicker\.jsx"/);
  assert.match(src, /setScript\(applyOpening\(script, text\)\)/);
});
test("Publish shows the caption suggestion with a Use button; nothing is filled until it is pressed", async () => {
  const src = await read("../src/pages/Publish.jsx");
  assert.match(src, /import CaptionSuggest from "\.\.\/components\/CaptionSuggest\.jsx"/);
  assert.match(src, /onUse=\{/);
  assert.match(src, /isCopyPlatform\(selectedPlatforms\[0\]\)/);
});
test("the picker never writes anything itself: it only calls onPick when a hook button is pressed", async () => {
  const src = await read("../src/components/HookPicker.jsx");
  const calls = src.match(/onPick\(/g) || [];
  assert.equal(calls.length, 1);
  assert.match(src, /role="dialog"/);
  assert.match(src, /aria-modal="true"/);
});
