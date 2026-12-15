// Exports of reels over 40 scenes run ONE AT A TIME on the server (the join needs the whole box's memory). While such an export waits or
// runs the editor says so, calmly: the message is an information line, never styled or worded as a failure. Pure helpers + the polling
// loop Export and Share share. Unit-tested (test/largeReelQueue.test.js).

export const CANCELLED_TEXT = "Export cancelled. Your credits were refunded.";

const plural = (n, one, many) => (n === 1 ? one : many);

// queue = the `queue` object of the render start / status response: { state: "waiting"|"running", ahead?, exclusive }.
// -> { text, short, tone: "info", canCancel } or null (an ordinary reel has no queue field).
export function queueNotice(queue) {
  if (!queue || !queue.state) return null;
  if (queue.state === "waiting") {
    const ahead = Number(queue.ahead) || 0;
    return {
      tone: "info",
      canCancel: true,
      short: ahead > 0 ? "Large reel: waiting your turn…" : "Large reel: you're next…",
      text: ahead > 0
        ? `Large reel: exports one at a time. ${ahead} ${plural(ahead, "export is", "exports are")} ahead of yours. Yours starts on its own when it's your turn; you can leave this page open.`
        : "Large reel: exports one at a time. You're next: your export starts as soon as the current one finishes.",
    };
  }
  if (queue.state === "running") {
    return {
      tone: "info",
      canCancel: false,
      short: "Large reel: exporting…",
      text: "Large reel: exporting on its own, so it can use the whole server. This takes a little longer than a short reel.",
    };
  }
  return null;
}

// Puts the notice into the export indicator (a <div>): its text, a calm colour, and, while the export is still waiting, a Cancel button.
// `onCancel` is called when it is pressed. A null notice leaves the indicator as it was.
export function applyQueueNotice(el, notice, { onCancel } = {}) {
  if (!el || !notice) return;
  const doc = el.ownerDocument;
  let text = el.querySelector?.("[data-queue-text]");
  if (!text) {
    el.textContent = "";
    text = doc.createElement("div"); text.setAttribute("data-queue-text", "1"); text.setAttribute("data-testid", "queue-notice");
    el.appendChild(text);
  }
  text.textContent = notice.text;
  el.style.maxWidth = "440px"; el.style.lineHeight = "1.45"; el.style.borderColor = "rgba(77,208,255,0.4)"; el.style.color = "#4dd0ff";
  let btn = el.querySelector("[data-queue-cancel]");
  if (notice.canCancel && onCancel) {
    if (!btn) {
      btn = doc.createElement("button"); btn.type = "button"; btn.setAttribute("data-queue-cancel", "1"); btn.setAttribute("data-testid", "queue-cancel");
      btn.textContent = "Cancel export";
      btn.style.cssText = "display:block;margin:12px auto 0;background:transparent;border:1px solid rgba(77,208,255,0.5);color:#4dd0ff;border-radius:8px;padding:6px 14px;font-size:12px;font-weight:600;cursor:pointer;";
      btn.addEventListener("click", () => { btn.disabled = true; btn.textContent = "Cancelling…"; onCancel(); });
      el.appendChild(btn);
    }
  } else if (btn) {
    btn.remove();
  }
}

// POST /api/render/cancel/:jobId (only works while the export is still waiting).
export async function requestCancel({ jobId, getAuthHeaders, fetchFn = fetch }) {
  const res = await fetchFn(`/api/render/cancel/${jobId}`, { method: "POST", headers: await getAuthHeaders() });
  return res.ok;
}

// The loop Export and Share share (every 5 s, fresh auth headers each time: a closed tab does not kill the job). onPoll sees every poll so
// the caller can show the queue state. -> { status: "completed"|"failed"|"timeout", url, error, cancelled, restarted, disclosureTriggered }.
// `restarted`: the server restarted while the export was running; it was failed and refunded at boot (error carries the plain-words message).
export async function pollRenderJob({ jobId, getAuthHeaders, fetchFn = fetch, intervalMs = 5000, deadlineMs = 3600000, onPoll, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now }) {
  const deadline = now() + deadlineMs;
  while (now() < deadline) {
    await sleep(intervalMs);
    const poll = await (await fetchFn(`/api/render/status/${jobId}`, { headers: await getAuthHeaders() })).json();
    onPoll?.(poll);
    if (poll.status === "completed") return { status: "completed", url: poll.url, error: null, cancelled: false, restarted: false, disclosureTriggered: !!poll.disclosureTriggered };
    if (poll.status === "failed") return { status: "failed", url: null, error: poll.error || "Render failed", cancelled: !!poll.cancelled, restarted: !!poll.restarted, disclosureTriggered: false };
  }
  return { status: "timeout", url: null, error: null, cancelled: false, restarted: false, disclosureTriggered: false };
}

// The calm ending for an export that did not finish through no fault of the user's (cancelled by them, or interrupted by a server restart):
// the message in the indicator, in the same cyan as the rest of the export message, never the red of a failure; it stays long enough to read
// (the restart message asks the user to export again), then goes.
export function calmEnd(el, text, { ms = 8000, setTimeoutFn = setTimeout } = {}) {
  if (!el) return;
  el.textContent = text;
  el.style.borderColor = "rgba(77,208,255,0.4)";
  el.style.color = "#4dd0ff";
  setTimeoutFn(() => el.remove(), ms);
}
