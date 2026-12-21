// Runs the editor's export message flow (the REAL utils/largeReelQueue.js: queueNotice, applyQueueNotice, requestCancel, pollRenderJob) against a
// scripted server. The test advances the polling loop by hand (window.__advance) so each state can be looked at and photographed.
// Indicator styling is the same string EditorV2.jsx gives #v2-render-indicator. Used by test/e2e/largeReelQueue.e2e.mjs.
import { queueNotice, applyQueueNotice, requestCancel, pollRenderJob, calmEnd, CANCELLED_TEXT } from "/src/utils/largeReelQueue.js";
window.__calls = [];
window.__polls = [];
window.__result = null;
window.fetch = async (url, init = {}) => {
  window.__calls.push({ url: String(url), method: init.method || "GET" });
  if (String(url).startsWith("/api/render/cancel/")) return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "content-type": "application/json" } });
  const next = window.__polls.shift() || { status: "processing" };
  return new Response(JSON.stringify(next), { status: 200, headers: { "content-type": "application/json" } });
};
window.__saved = [];
window.__start = async (startQueue) => {
  const ind = document.createElement("div");
  ind.id = "v2-render-indicator";
  ind.textContent = "⏳ Rendering your reel… this may take a few minutes";
  ind.style.cssText = "position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(6,9,15,0.95);border:1px solid rgba(77,208,255,0.4);color:#4dd0ff;padding:20px 32px;border-radius:12px;font-weight:600;font-size:14px;z-index:99999;box-shadow:0 8px 40px rgba(0,0,0,0.6);text-align:center;";
  document.body.appendChild(ind);
  const getAuthHeaders = async () => ({});
  const jobId = "job1";
  const showQueue = (q) => {
    const n = queueNotice(q);
    if (!n) return;
    applyQueueNotice(document.getElementById("v2-render-indicator"), n, { onCancel: () => requestCancel({ jobId, getAuthHeaders }).catch(() => {}) });
    window.__saved.push(n.short);
  };
  showQueue(startQueue);
  const polled = await pollRenderJob({ jobId, getAuthHeaders, sleep: () => new Promise((r) => { window.__advance = r; }), onPoll: (p) => showQueue(p.queue) });
  if (polled.restarted) { calmEnd(ind, polled.error); }
  else if (polled.cancelled) { ind.textContent = CANCELLED_TEXT; }
  else if (polled.status === "completed") { ind.textContent = "✅ Export complete — your download has started"; }
  else { ind.textContent = "✗ Render failed — " + polled.error; ind.style.color = "#f87171"; }
  window.__result = polled;
};
window.__ready = true;
