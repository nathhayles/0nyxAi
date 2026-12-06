// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readAvatarList, supportsAvatarIV, AVATARS_LOAD_FAILED } from "../src/utils/heygenAvatars.js";

test("success: the list", () => {
  const avatars = [{ avatar_id: "a" }];
  assert.deepEqual(readAvatarList(true, { avatars }), { avatars, error: null });
  assert.deepEqual(readAvatarList(true, { avatars: [] }), { avatars: [], error: null });
});

test("HeyGen failure (502/503): the server's message, not an empty picker", () => {
  const error = "We couldn't load avatars from HeyGen right now. Please try again later.";
  assert.deepEqual(readAvatarList(false, { error, code: "HEYGEN_UNAVAILABLE" }), { avatars: [], error });
});

test("no usable body: a fallback message", () => {
  assert.equal(readAvatarList(false, null).error, AVATARS_LOAD_FAILED);
  assert.equal(readAvatarList(false, { error: "  " }).error, AVATARS_LOAD_FAILED);
  assert.equal(readAvatarList(true, { nope: 1 }).error, AVATARS_LOAD_FAILED);
});

test("Avatar IV only where the look supports it", () => {
  assert.equal(supportsAvatarIV({ engines: ["avatar_iii", "avatar_iv"] }), true);
  assert.equal(supportsAvatarIV({ engines: ["avatar_iii"] }), false);
  assert.equal(supportsAvatarIV({ avatar_id: "old" }), true);
  assert.equal(supportsAvatarIV(null), true);
});
