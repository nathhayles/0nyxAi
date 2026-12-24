// Waiting for a video job. The server gives a provider 45 minutes; the client
// waits a little longer, and never calls a job failed just because it stopped
// watching.
export const CLIENT_WAIT_MS = 50 * 60 * 1000;
const SLOW_AFTER_MS = 10 * 60 * 1000;
export const pollDelay = (elapsed) => (elapsed < SLOW_AFTER_MS ? 5000 : 20000);

// { httpStatus, body } from /api/kling/status -> the outcome, or null while running.
export function jobOutcome({ httpStatus, body }) {
  if (httpStatus === 404) return { status: "failed", error: "That video job no longer exists." };
  if (body?.status === "completed") {
    return body.videoUrl ? { status: "completed", poll: body } : { status: "failed", error: "The video came back empty." };
  }
  if (body?.status === "failed") return { status: "failed", error: body.error || "Generation failed" };
  return null;
}

// check() resolves to { httpStatus, body }; a throw is a dropped connection.
export async function waitForJob({ check, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now, waitMs = CLIENT_WAIT_MS }) {
  const start = now();
  while (now() - start < waitMs) {
    await sleep(pollDelay(now() - start));
    let answer;
    try { answer = await check(); } catch { continue; }
    const outcome = jobOutcome(answer);
    if (outcome) return outcome;
  }
  return { status: "pending" };
}

export const sceneMedia = (scene) => scene?.mediaUrl || scene?.url || "";
export const isStillGenerating = (scene) => !!(scene?.generationPending && scene?.jobId);

// A finished video is put on the scene only if the scene still shows what it
// showed when Generate was pressed; otherwise the user is offered it.
export function lateResultAction(scene) {
  const media = sceneMedia(scene);
  return !media || media === scene?.jobReplaces ? "apply" : "offer";
}
