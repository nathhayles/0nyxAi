// Mounts the REAL VisualsPanel / SfxPanel / StylesPanel inside the editor's real CSS and side-panel markup
// (#editor-v2 > .sidePanel), with a faked network. ?panel=ai|sfx|styles  &w=<side panel width px>
// Used by test/e2e/batch5.e2e.mjs.
import "/src/styles/onyx.css";
import "/src/styles/editor.css";
// Synthetic AI Studio rows (nothing real: fake ids, names and a fake host the e2e answers itself). Same cases as production had:
// 20 rows whose thumbnail is the video itself (mp4 and webm), 7 with a real jpg, 1 with a jpg on another path, 1 whose video is gone.
const HOST = "https://assets.example.test";
const rows = Array.from({ length: 29 }, (_, i) => {
  const base = { id: `row${i}`, name: `Sample scene ${i + 1}`, media_type: "video", duration: 5, created_at: `2026-01-${String(28 - i).padStart(2, "0")}T00:00:00Z` };
  if (i < 20) { const u = `${HOST}/clips/sample-${i}.${i % 2 ? "webm" : "mp4"}`; return { ...base, url: u, thumbnail_url: u }; }
  if (i < 27) return { ...base, url: `${HOST}/clips/sample-${i}.mp4`, thumbnail_url: `${HOST}/thumbs/thumb_${i}.jpg` };
  if (i === 27) return { ...base, url: `${HOST}/clips/sample-${i}.mp4`, thumbnail_url: `${HOST}/other/frame_${i}.jpg` };
  return { ...base, url: `${HOST}/clips/gone.mp4`, thumbnail_url: `${HOST}/thumbs/thumb_${i}.jpg` };
});
const q = new URLSearchParams(location.search);
const panel = q.get("panel") || "ai";
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
const LONG = "Whoosh_transition_cinematic_impact_long_file_name_with_no_spaces_at_all_final_v3_master_44k_stereo.wav";
const SFX = [
  { id: "a", name: "Whoosh", url: "/h/a.wav", duration: 1.2, license: "CC0" },
  { id: "b", name: LONG, url: "/h/b.wav", duration: 3.4, license: "CC-BY" },
  { id: "c", name: "Applause crowd cheering stadium big", url: "/h/c.wav", duration: 9, license: "CC-BY" },
];
window.__calls = [];
window.__applied = [];
window.__errors = [];
window.__mock = { aiRows: rows };
window.fetch = async (input, init = {}) => {
  const url = String(typeof input === "string" ? input : input.url);
  window.__calls.push({ url, method: init.method || "GET", body: typeof init.body === "string" ? init.body : null });
  if (url.startsWith("/api/ai-studio-library") && (init.method || "GET") === "GET") return json(window.__mock.aiRows);
  if (url.startsWith("/api/media?assetType=sfx")) return json({ items: [{ url: "/h/up1.wav", name: LONG }, { url: "/h/up2.wav", name: "my recording.wav" }] });
  if (url.startsWith("/api/stock/sfx")) return json({ items: SFX });
  if (url.startsWith("/h/")) return new Response(new Uint8Array(0), { status: 200 });
  return json({});
};
window.addEventListener("error", (e) => window.__errors.push(String(e.message)));
window.addEventListener("unhandledrejection", (e) => window.__errors.push("rejection: " + String(e.reason)));
const React = await import("react");
const { createRoot } = await import("react-dom/client");
function Ai() {
  const [tab, setTab] = React.useState("aistudio");
  return React.createElement(window.__Visuals, { tab, setTab, libraryKey: "onyx_ai_studio_library_v1", scenes: [], activeScene: null, activeSceneObj: null, onSelect: (p) => window.__applied.push(p) });
}
function Sfx() {
  const [tab, setTab] = React.useState("stock");
  const [vol, setVol] = React.useState(80);
  return React.createElement(window.__Sfx, { tab, setTab, activeScene: "s1", activeSceneNumber: 1, activeSceneObj: null, sfxVolume: vol, setSfxVolume: setVol, applySfxToActiveScene: (url, name) => window.__applied.push({ url, name }), clearSceneSfx() {} });
}
function Styles() {
  // ?bg=<css>  ?alpha=<0..1> on scene 1 (and 0.3 on scene 2)  ?free=1: the panel's own Themes / Captions / Custom tabs
  const mk = (id, a) => ({ id, narration: "Hello there", caption_style: "solid", caption_bg_color: q.get("bg") || "rgba(0,0,0,0.8)", ...(a !== null ? { caption_bg_alpha: a } : {}) });
  const [scenes, setScenes] = React.useState([mk("s1", q.get("alpha") !== null ? Number(q.get("alpha")) : null), mk("s2", q.get("alpha") !== null ? 0.3 : null)]);
  window.__scenes = scenes;
  return React.createElement(window.__Styles, { scenes, setScenes: (f) => setScenes(f), activeScene: "s1", ...(q.get("free") ? {} : { forcedTab: "custom" }), onSave() {} });
}
window.__Visuals = (await import("/src/components/VisualsPanel.jsx")).default;
window.__Sfx = (await import("/src/components/SfxPanel.jsx")).default;
window.__Styles = (await import("/src/components/StylesPanel.jsx")).default;
const { resolveTimelineDrop } = await import("/src/utils/timelineDrop.js");
window.__drops = [];
const w = Number(q.get("w") || 320);
const Comp = { ai: Ai, sfx: Sfx, styles: Styles }[panel];
document.body.innerHTML = `<div id="editor-v2" style="height:100vh;display:flex"><div id="mount" class="sidePanel" style="width:${w}px;margin-left:0;padding:0 12px;box-sizing:border-box"></div></div><div id="root"></div>`;
const dz = document.createElement("div");
dz.id = "sfx-track"; dz.textContent = "SFX track"; dz.style.cssText = "position:fixed;right:10px;bottom:10px;width:160px;height:50px;background:#223;color:#fff";
dz.ondragover = (e) => e.preventDefault();
dz.ondrop = (e) => {
  e.preventDefault();
  const media = JSON.parse(e.dataTransfer.getData("application/onyx-media") || "null");
  window.__drops.push({ media, result: resolveTimelineDrop({ key: "sfx", clips: [] }, media, { cursorTime: 1, time: 1, videoTrack: { key: "video", clips: [] } }) });
};
document.body.appendChild(dz);
createRoot(document.getElementById("mount")).render(React.createElement(Comp));
window.__ready = true;
