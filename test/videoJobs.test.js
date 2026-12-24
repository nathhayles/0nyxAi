import test from "node:test";
import assert from "node:assert/strict";
import { waitForJob, jobOutcome, lateResultAction, isStillGenerating, CLIENT_WAIT_MS } from "../src/utils/videoJobs.js";

// A fake clock that sleep() moves on.
const clock = () => { let t = 0; return { now: () => t, sleep: async (ms) => { t += ms; } }; };
const running = { httpStatus: 200, body: { status: "pending" } };
const done = { httpStatus: 200, body: { status: "completed", videoUrl: "v" } };

test("a result after 30 minutes still arrives", async () => {
  const c = clock();
  const out = await waitForJob({ ...c, check: async () => (c.now() >= 30 * 60_000 ? done : running) });
  assert.equal(out.poll.videoUrl, "v");
});
test("outlasts the server's 45 minutes, and ends as pending rather than failed", async () => {
  const c = clock();
  assert.deepEqual(await waitForJob({ ...c, check: async () => running }), { status: "pending" });
  assert.ok(CLIENT_WAIT_MS > 45 * 60_000 && c.now() >= CLIENT_WAIT_MS);
});
test("dropped connections and odd answers are not failures", async () => {
  let n = 0;
  const out = await waitForJob({ ...clock(), check: async () => {
    n++;
    if (n === 1) throw new Error("offline");
    if (n === 2) return { httpStatus: 502, body: {} };
    return done;
  } });
  assert.equal(out.status, "completed");
});
test("failed, gone and empty jobs are failures", () => {
  assert.equal(jobOutcome({ httpStatus: 200, body: { status: "failed", error: "x" } }).error, "x");
  assert.equal(jobOutcome({ httpStatus: 404, body: {} }).status, "failed");
  assert.equal(jobOutcome({ httpStatus: 200, body: { status: "completed" } }).status, "failed");
  assert.equal(jobOutcome(running), null);
});
test("a late video never overwrites media the user has changed", () => {
  assert.equal(lateResultAction({}), "apply");
  assert.equal(lateResultAction({ mediaUrl: "old", jobReplaces: "old" }), "apply");
  assert.equal(lateResultAction({ mediaUrl: "upload", jobReplaces: "old" }), "offer");
  assert.equal(lateResultAction({ mediaUrl: "something" }), "offer");   // saved before jobReplaces existed
});
test("still generating needs both the flag and a job", () => {
  assert.equal(isStillGenerating({ generationPending: true, jobId: "j" }), true);
  assert.equal(isStillGenerating({ generationPending: true }), false);
  assert.equal(isStillGenerating({ generationPending: false, jobId: "j" }), false);
});
