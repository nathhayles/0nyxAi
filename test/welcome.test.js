import test from "node:test";
import assert from "node:assert/strict";
import { shouldShowWelcome } from "../src/utils/welcome.js";

const newUser = { created_at: "2027-01-02T00:00:00Z", user_metadata: {} };

test("the welcome video is for new users until they say not to show it", () => {
  assert.equal(shouldShowWelcome(newUser), true);
  assert.equal(shouldShowWelcome(newUser, { seen: true }), false);
  assert.equal(shouldShowWelcome({ ...newUser, user_metadata: { welcome_hidden: true } }), false);
  assert.equal(shouldShowWelcome({ ...newUser, created_at: "2026-06-01T00:00:00Z" }), false);
  assert.equal(shouldShowWelcome(null), false);
  assert.equal(shouldShowWelcome({ created_at: "2026-06-01T00:00:00Z" }, { seen: true, search: "?welcome=1" }), true);
});
