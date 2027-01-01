import React, { useEffect, useState } from "react";
import { supabase } from "../supabaseClient.js";
import HelpTooltip from "../components/HelpTooltip.jsx";
import { purchasesAllowed, storeSafeMessage } from "../utils/nativeApp.js";
import { Plus, FolderPlus, Folder, FolderOpen, MoreHorizontal, Pencil, Type, Link2, Download, Send, Trash2, Search, Film } from "lucide-react";
import "../styles/dashboard.css";
import { sourceAudio, videoRow } from "../utils/videoRowAudio.js";

const isMobileDevice = () =>
  window.innerWidth < 1024 ||
  /Android|iPhone|iPad|iPod|Opera Mini|IEMobile|Mobile/i.test(navigator.userAgent);

// EditorV2 hard-gates itself below 1024px ("Editor requires a desktop
// browser") -- before Phase 2, tapping a reel on mobile was a dead end.
// Same isMobileDevice() check EditorV2 itself uses, routed to the new
// lightweight review/trim/caption/publish flow instead.
const openReel = (id) => {
  window.location.href = isMobileDevice() ? `/review?reelId=${id}` : `/editor?reelId=${id}`;
};

const ADMIN_UUIDS = ["d7c733c8-31dd-49b2-bffa-655b7d13ce11"];

export default function Dashboard() {
  const [reels, setReels] = useState([]);
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [renameVal, setRenameVal] = useState("");
  const [movingReel, setMovingReel] = useState(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [activeFolder, setActiveFolder] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [publishHistory, setPublishHistory] = useState({});
  const [query, setQuery] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const user = data?.user ?? null;
      setCurrentUser(user);
    });
  }, []);

  async function getHeaders() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { window.location.href = "/"; return {}; }
    return { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" };
  }

  async function load() {
    const headers = await getHeaders();
    const [reelsRes, foldersRes, historyRes] = await Promise.all([
      fetch("/api/reels", { headers }),
      fetch("/api/folders", { headers }),
      fetch("/api/reels/publish-history", { headers }),
    ]);
    const reelsData = await reelsRes.json().catch(() => null);
    const foldersData = await foldersRes.json().catch(() => null);
    // A 403 (e.g. expired/missing trial) returns an error object, not an
    // array — without this guard that object got assigned straight into
    // state and crashed every .map() call below with "x.map is not a
    // function", rendering a blank screen with no console-visible cause.
    setReels(reelsRes.ok && Array.isArray(reelsData) ? reelsData : []);
    setFolders(foldersRes.ok && Array.isArray(foldersData) ? foldersData : []);
    // publish-history only feeds the per-platform status badges — it's
    // supplementary, so a failure here must never crash the page or
    // clobber the reels/folders loadError set below.
    const historyData = await historyRes.json().catch(() => ({}));
    setPublishHistory(historyRes.ok && historyData ? historyData : {});
    if (!reelsRes.ok || !foldersRes.ok) {
      setLoadError((!reelsRes.ok && reelsData?.message) || (!foldersRes.ok && foldersData?.message) || "Could not load your dashboard. Please try again.");
    } else {
      setLoadError("");
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function deleteReel(id) {
    if (!confirm("Delete this reel? Its share links will stop working.")) return;
    const headers = await getHeaders();
    await fetch(`/api/reels/${id}`, { method: "DELETE", headers });
    setReels(r => r.filter(x => x.id !== id));
    setMenuOpen(null);
  }

  async function renameReel(id) {
    const headers = await getHeaders();
    await fetch(`/api/reels/${id}`, { method: "PUT", headers, body: JSON.stringify({ title: renameVal }) });
    setReels(r => r.map(x => x.id === id ? { ...x, title: renameVal } : x));
    setRenaming(null);
  }

  async function moveToFolder(reelId, folderId) {
    const headers = await getHeaders();
    await fetch(`/api/reels/${reelId}`, { method: "PUT", headers, body: JSON.stringify({ folder_id: folderId }) });
    setReels(r => r.map(x => x.id === reelId ? { ...x, folder_id: folderId } : x));
    setMovingReel(null);
    setMenuOpen(null);
  }

  async function createFolder() {
    if (!newFolderName.trim()) return;
    const headers = await getHeaders();
    const res = await fetch("/api/folders", { method: "POST", headers, body: JSON.stringify({ name: newFolderName }) });
    const f = await res.json();
    setFolders(prev => [...prev, f]);
    setNewFolderName("");
    setShowNewFolder(false);
  }

  // Loads the reel and renders it for a share link or a download.
  async function renderReel(id, renderMode) {
    setMenuOpen(null);
    const headers = await getHeaders();
    const reelRes = await fetch(`/api/reels/${id}`, { headers });
    const reel = await reelRes.json();
    if (!reel.scenes || !reel.scenes.length) { alert("No scenes in this reel yet."); return null; }
    const row = videoRow(reel.timeline?.tracks);
    const scenes = reel.scenes.filter(s => s.url || s.mediaUrl).map(s => ({ type: s.mediaType || "video", url: s.url || s.mediaUrl, duration: s.duration || 3, voiceoverUrl: s.voiceoverUrl || null, ...sourceAudio(s, row) }));
    const renderRes = await fetch("/api/render", { method: "POST", headers, body: JSON.stringify({ scenes, renderMode }) });
    return renderRes.json();
  }

  async function shareReel(r) {
    const data = await renderReel(r.id, "share");
    if (!data) return;
    if (!data.url) { alert("Share failed: " + (data.error || "unknown")); return; }
    const rawUrl = data.url.startsWith("http") ? data.url : window.location.origin + data.url;
    const encoded = btoa(rawUrl).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    const shareUrl = `${window.location.origin}/preview/${encoded}?ref=nathhayles`;
    await navigator.clipboard.writeText(shareUrl);
    alert("Share link copied to clipboard");
    window.open(shareUrl, "_blank");
  }

  async function downloadReel(r) {
    const data = await renderReel(r.id, "download");
    if (!data) return;
    if (!data.url) { alert("Download failed: " + (data.error || "unknown error")); return; }
    const a = document.createElement("a");
    a.href = data.url;
    a.download = (r.title || "reel") + ".mp4";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  const inFolder = reels.filter(r => activeFolder ? r.folder_id === activeFolder : !r.folder_id);
  const needle = query.trim().toLowerCase();
  const visibleReels = needle ? inFolder.filter(r => (r.title || "Untitled Reel").toLowerCase().includes(needle)) : inFolder;

  if (loading) return <div className="db db-loading">Loading...</div>;

  return (
    <div className="db" onClick={() => { setMenuOpen(null); setMovingReel(null); }}>
      {loadError && (
        <div className="db-error" role="alert">
          {storeSafeMessage(loadError)} {purchasesAllowed() && loadError.toLowerCase().includes("trial") && <a href="/pricing">Upgrade now</a>}
        </div>
      )}

      <div className="db-head">
        <div>
          <div className="db-title-row">
            <h1>Your projects</h1>
            <HelpTooltip topic="dashboard" />
          </div>
          <p>Drafts, scheduled videos, and published reels.</p>
        </div>
        <button type="button" className="db-new" onClick={() => window.location.href="/studio"}><Plus size={18} /> New reel</button>
      </div>

      <div className="db-bar">
        <div className="db-folders">
          <button type="button" className="db-chip" aria-pressed={!activeFolder} onClick={() => setActiveFolder(null)}>All reels</button>
          {folders.map(f => (
            <button type="button" key={f.id} className="db-chip" aria-pressed={activeFolder===f.id} onClick={() => setActiveFolder(f.id)}><Folder size={14} />{f.name}</button>
          ))}
          {showNewFolder
            ? <span className="db-newfolder">
                <input autoFocus aria-label="Folder name" value={newFolderName} onChange={e=>setNewFolderName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&createFolder()} placeholder="Folder name" />
                <button type="button" className="db-chip" onClick={createFolder}>Add</button>
              </span>
            : <button type="button" className="db-chip db-chip-new" onClick={() => setShowNewFolder(true)}><FolderPlus size={14} />New folder</button>}
        </div>
        <label className="db-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="Search reels by title" placeholder="Search reels" value={query} onChange={e => setQuery(e.target.value)} />
        </label>
      </div>

      {!visibleReels.length && !loadError && (
        <div className="db-empty">
          <Film size={34} aria-hidden="true" />
          <h2>{needle ? "No reels match your search" : activeFolder ? "This folder is empty" : "No reels here yet"}</h2>
          {!needle && <p>{activeFolder ? "Move a reel here from its menu." : "Start one in the studio and it will appear here."}</p>}
        </div>
      )}

      <div className="db-grid">
        {visibleReels.map(r => (
          <article key={r.id} className="db-card" onClick={e=>e.stopPropagation()}>
            <button type="button" className="db-thumb" onClick={() => openReel(r.id)} aria-label={`Open ${r.title||"Untitled Reel"}`}>
              <span className="db-noimg"><Film size={28} aria-hidden="true" />No preview</span>
              {r.thumbnail_url && <img src={r.thumbnail_url} alt="" loading="lazy" onError={e=>{e.target.style.display="none";}} />}
            </button>
            <div className="db-meta">
              <div className="db-meta-text">
                {renaming===r.id
                  ? <input autoFocus aria-label="Reel title" value={renameVal} onChange={e=>setRenameVal(e.target.value)} onKeyDown={e=>{ if (e.key==="Enter") renameReel(r.id); if (e.key==="Escape") setRenaming(null); }} />
                  : <h3 title={r.title||"Untitled Reel"}>{r.title||"Untitled Reel"}</h3>}
                <time>{new Date(r.updated_at).toLocaleDateString()}</time>
              </div>
              <button type="button" className="db-more" aria-label="Reel actions" aria-expanded={menuOpen===r.id} onClick={e=>{e.stopPropagation();setMovingReel(null);setMenuOpen(menuOpen===r.id?null:r.id);}}><MoreHorizontal size={20} /></button>
            </div>
            {!!publishHistory[r.id]?.length && (
              <div className="db-badges">
                {publishHistory[r.id].map(h => (
                  <span key={h.platform} title={`${h.platform}: ${h.status}`} className={h.status==="published" ? "live" : ""}>{h.platform}</span>
                ))}
              </div>
            )}
            {menuOpen===r.id && (
              <div className="db-menu">
                <button type="button" onClick={()=>openReel(r.id)}><Pencil size={15} />Edit</button>
                <button type="button" onClick={()=>{setRenaming(r.id);setRenameVal(r.title||"");setMenuOpen(null);}}><Type size={15} />Rename</button>
                <button type="button" onClick={()=>{setMovingReel(r.id);setMenuOpen(null);}}><FolderOpen size={15} />Move to folder</button>
                <button type="button" onClick={()=>shareReel(r)}><Link2 size={15} />Copy share link</button>
                <button type="button" onClick={()=>downloadReel(r)}><Download size={15} />Download</button>
                <button type="button" onClick={()=>{ setMenuOpen(null); window.location.href=`/publish?reelId=${r.id}`; }}><Send size={15} />Publish</button>
                <button type="button" className="danger" onClick={()=>deleteReel(r.id)}><Trash2 size={15} />Delete</button>
              </div>
            )}
            {movingReel===r.id && (
              <div className="db-menu">
                <span>Move to folder</span>
                <button type="button" onClick={()=>moveToFolder(r.id,null)}><FolderOpen size={15} />No folder</button>
                {folders.map(f=>(
                  <button type="button" key={f.id} onClick={()=>moveToFolder(r.id,f.id)}><Folder size={15} />{f.name}</button>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
