// What a browser error report may contain, and when one is sent. No DOM here so it can be tested;
// src/errorReporting.js wires it to the page. The server (lib/clientErrors.js) scrubs again.
//
// Sent: error type, a scrubbed message, stack frames as file:line, the page path with ids removed.
// Never sent: query strings, emails, tokens, quoted text, anything typed into the page.
import { isChunkLoadError } from "../staleChunkRecovery.js";

const MAX_PER_LOAD = 10;
const NOISE = /^(Script error\.?$|ResizeObserver loop)/i;
const EXTENSION = /(chrome|moz|safari-web)-extension:\/\//i;

// Replaces any run of 12+ characters the message shares with something the user typed.
function redactTyped(text, typed) {
  let out = text;
  for (const value of typed) {
    const v = String(value || "").trim();
    if (v.length < 4) continue;
    out = out.split(v).join("…");
    for (let i = 0; i + 12 <= out.length; i++) {
      let len = 0;
      while (i + len < out.length && v.includes(out.slice(i, i + len + 1))) len++;
      if (len >= 12) out = out.slice(0, i) + "…" + out.slice(i + len);
    }
  }
  return out;
}

export function scrubText(text, typed = []) {
  let out = redactTyped(String(text ?? "").slice(0, 2000), typed);
  // Browsers quote property names: "(reading 'map')". Those are code, not user text.
  const kept = [];
  out = out.replace(/\((reading|setting) '([A-Za-z_$][\w$]{0,40})'\)/g, (m) => `\u0000${kept.push(m) - 1}\u0000`);
  out = out
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[link]")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")
    .replace(/\bBearer\s+\S+/gi, "[token]")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]")
    .replace(/"[^"]*("|$)|“[^”]*(”|$)|`[^`]*(`|$)/g, "…")
    .replace(/(?<![A-Za-z])'[^']*('(?![A-Za-z])|$)/g, "…")
    .replace(/\b(\w*(?:token|key|password|secret|signature))\s*[=:]\s*\S+/gi, "$1=[removed]")
    .replace(/\?\S*=\S*/g, "")
    .replace(/\b(?=[\w-]*\d)[\w-]{20,}\b/g, "[id]");
  out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]);
  return out.replace(/\s+/g, " ").trim().slice(0, 200);
}

export function frames(stack) {
  const out = [];
  for (const line of String(stack || "").split("\n")) {
    // Chrome: "at fn (url:1:2)"; Firefox and Safari: "fn@url:1:2". The message lines match neither.
    const m = line.match(/^\s*at (?:(?:async )?([\w$.<>]+) \()?([^\s()]+):(\d+):(\d+)\)?\s*$/)
      || line.match(/^([\w$.<>/*]*)@(\S+):(\d+):(\d+)\s*$/);
    if (!m) continue;
    const file = m[2].split(/[?#]/)[0].split("/").pop();
    out.push(`${m[1] || "?"}@${file}:${m[3]}:${m[4]}`);
    if (out.length === 8) break;
  }
  return out;
}

export function pageShape(path) {
  return String(path || "/").split(/[?#]/)[0].split("/")
    .map((part) => (part === "" || /^[a-z]{1,30}(-([a-z]{1,30}|v?\d{1,2}))*$/.test(part) ? part : ":id")).join("/") || "/";
}

export function createReporter({ send, page, typed, reloading = () => false, build = "" }) {
  const seen = new Set();
  return function report(kind, error) {
    try {
      const isError = !!error && typeof error === "object" && typeof error.message === "string";
      const name = isError ? String(error.name || "Error").replace(/[^\w]/g, "").slice(0, 40) : "Rejection";
      if (name === "AbortError") return;
      if (isError && NOISE.test(error.message)) return;
      if (EXTENSION.test(String(error?.stack || ""))) return;
      // An old tab after a deploy: it reloads itself. Still reported if no reload is coming.
      if (isChunkLoadError(error) && reloading()) return;
      const message = isError ? scrubText(error.message, typed()) : `Rejected with a ${typeof error}, not an Error`;
      const stack = frames(error?.stack);
      const key = `${name}|${message.replace(/\d+/g, "N")}|${stack[0] || ""}`;
      if (seen.has(key) || seen.size >= MAX_PER_LOAD) return;
      seen.add(key);
      send({ kind, name, message, frames: stack, page: pageShape(page()), build });
    } catch {
      // Reporting an error must never cause one.
    }
  };
}
