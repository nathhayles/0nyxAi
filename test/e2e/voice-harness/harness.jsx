// A page that mounts the REAL VoiceOverPanel with a faked network: a fake ElevenLabs library of 400 voices that answers
// language / search / ids / paging like the backend does, plus switches for a failed or still-building index.
// Used by test/e2e/voicePanel.e2e.mjs.
const LANGS = ["en", "es", "de", "ja", "fr"];
const NAMES = ["Aria", "Bruno", "Carla", "Dmitri"];
const VOICES = Array.from({ length: 400 }, (_, i) => ({
  id: `v${i}`, name: `${NAMES[i % 4]} ${i}`, gender: i % 2 ? "female" : "male", accent: ["british", "american", "neutral"][i % 3], language: LANGS[i % 5], languages: [LANGS[i % 5]],
  category: "professional", preview_url: "", description: "A warm narrator", labels: { gender: i % 2 ? "female" : "male", language: LANGS[i % 5], accent: "x" },
}));
const FALLBACK = [0, 1, 2].map((i) => ({ ...VOICES[i], id: `std${i}`, name: `Standard ${i}`, category: "premade", language: "en" }));
window.__calls = [];
window.__mock = { mode: "ok", favorites: [] };
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
const words = (s) => " " + String(s).toLowerCase().replace(/[^a-z0-9]+/g, " ");
function library(url) {
  const p = new URL(url, "http://x").searchParams;
  let list = VOICES;
  if (p.has("ids")) { const ids = p.get("ids").split(",").filter(Boolean); list = VOICES.filter((v) => ids.includes(v.id)); }
  else { const lang = (p.get("language") || "").split("-")[0]; if (lang) list = list.filter((v) => v.languages.includes(lang)); if (p.get("gender")) list = list.filter((v) => v.gender === p.get("gender")); }
  const q = (p.get("q") || "").toLowerCase().split(/\s+/).filter(Boolean);
  if (q.length) list = list.filter((v) => q.every((t) => words(`${v.name} ${v.gender} ${v.accent} ${v.description}`).includes(" " + t)));
  const off = Number(p.get("offset") || 0), lim = Math.min(200, Number(p.get("limit") || 60)); // the server caps a page at 200
  return { voices: list.slice(off, off + lim), total: list.length, indexing: false, indexed: 400, ...(p.has("ids") ? { missing: (p.get("ids").split(",").filter(Boolean)).filter((id) => !VOICES.some((v) => v.id === id)) } : {}) };
}
window.fetch = async (input, init = {}) => {
  const url = String(typeof input === "string" ? input : input.url);
  window.__calls.push({ url, method: init.method || "GET", body: typeof init.body === "string" ? init.body : null });
  if (url.startsWith("/api/tts/voices?provider=elevenlabs")) {
    if (window.__mock.mode === "failed") return json({ voices: FALLBACK, total: 3, indexing: false, fallback: true, error: "The full voice library couldn't be loaded right now, so these are the standard premium voices. It will be retried in a few minutes." });
    if (window.__mock.mode === "indexing") return json({ voices: [], total: 0, indexing: true, indexed: 0 });
    return json(library(url));
  }
  if (url.startsWith("/api/tts/voices?provider=google")) return json({ voices: [{ id: "en-US-Chirp3-HD-Aoede", name: "Aoede", gender: "female", tier: "premium" }, { id: "en-US-Standard-C", name: "Standard C", gender: "female", tier: "standard" }] });
  if (url.startsWith("/api/tts/favorites") && (init.method || "GET") === "GET") return json({ favorites: window.__mock.favorites });
  if (url.startsWith("/api/tts/generate-batch")) return json({ success: false, error: "harness: stopped here" }, 400);
  if (url.startsWith("/api/media?assetType=voice")) return json({ items: [] });
  return json({});
};
const React = await import("react");
const { createRoot } = await import("react-dom/client");
const { default: VoiceOverPanel } = await import("/src/components/VoiceOverPanel.jsx");
function App() {
  const [scenes, setScenes] = React.useState([{ id: "s1", narration: "Hello there, this is a test.", duration: 5 }]);
  return React.createElement(VoiceOverPanel, { scenes, setScenes, voiceoverVolume: 100, setVoiceoverVolume: () => {}, generatingVoiceoverScenes: new Set(), setGeneratingVoiceoverScenes: () => {}, onSave: () => {} });
}
window.__errors = [];
window.addEventListener("error", (e) => window.__errors.push(String(e.message)));
window.addEventListener("unhandledrejection", (e) => window.__errors.push("rejection: " + String(e.reason)));
createRoot(document.getElementById("root")).render(React.createElement(App));
window.__ready = true;
