// Sends browser errors to POST /api/client-errors, which forwards them to the ops Telegram chat.
// What is sent and what is removed: utils/errorReport.js.
import { createReporter } from "./utils/errorReport.js";
import { isReloadingForStaleChunk } from "./staleChunkRecovery.js";

const API = import.meta.env.VITE_API_URL ?? "";
const typedValues = new Map(); // field element -> what was last in it; kept in memory only

function typed() {
  const now = [...document.querySelectorAll("input, textarea, [contenteditable='true']")].map((el) => el.value ?? el.textContent);
  return [...typedValues.values(), ...now];
}

const report = createReporter({
  typed,
  page: () => window.location.pathname,
  reloading: isReloadingForStaleChunk,
  send: (body) => {
    if (!import.meta.env.PROD) return;
    fetch(`${API}/api/client-errors`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {});
  },
});

// For error boundaries: React does not pass caught render errors to window.onerror.
export function reportCrash(error) {
  report("crash", error);
}

export function installErrorReporting() {
  document.addEventListener("input", (e) => {
    const value = e.target?.value ?? e.target?.textContent;
    if (typeof value !== "string") return;
    typedValues.delete(e.target);
    typedValues.set(e.target, value);
    if (typedValues.size > 50) typedValues.delete(typedValues.keys().next().value);
  }, true);
  window.addEventListener("error", (e) => { if (e.error || e.message) report("error", e.error || new Error(e.message)); });
  window.addEventListener("unhandledrejection", (e) => report("rejection", e.reason));
}
