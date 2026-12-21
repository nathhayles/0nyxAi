// "Publishing to" panel on the Publish page: for the selected brand, which
// connected account each selected platform will use, a Change link that lists
// the user's other accounts (this post only), and a rename field so a
// connection has a readable name. All wording/decisions live in
// utils/publishDestinations.js; this only draws them.
import { useState } from "react";
import { summaryLines, choiceList, cleanNicknameDraft } from "../utils/publishDestinations.js";

const small = { fontSize: 11, color: "#64748b" };
const linkBtn = { background: "none", border: "none", padding: 0, color: "#4dd0ff", fontSize: 12, fontWeight: 600, cursor: "pointer", textDecoration: "underline" };

export default function PublishDestinations({
  cardStyle, brandLabel, selectedPlatforms, platformMeta, dest, overrides, canConnect, canAutopost,
  onChoose, onConnect, onRename, loadError,
}) {
  const [openFor, setOpenFor] = useState(null);       // platform whose list is open
  const [renaming, setRenaming] = useState(null);     // { key, draft }
  const [busy, setBusy] = useState(false);
  const [renameError, setRenameError] = useState("");

  if (selectedPlatforms.length === 0) return null;
  const toggle = (platform) => { setOpenFor(openFor === platform ? null : platform); setRenaming(null); setRenameError(""); };
  const lines = summaryLines({ selectedPlatforms, brandLabel, dest, overrides });

  async function saveName(row) {
    setBusy(true); setRenameError("");
    try {
      await onRename(row, cleanNicknameDraft(renaming.draft));
      setRenaming(null);
    } catch (e) {
      setRenameError(e.message || "Could not save the name.");
    }
    setBusy(false);
  }

  return (
    <div style={{ ...cardStyle, padding: "14px 20px" }} data-testid="publish-destinations">
      <div data-tip="publish.destinations" style={{ fontSize: 11, fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "1px", marginBottom: 12 }}>
        Publishing to <span style={{ color: "#7de0ff", textTransform: "none", letterSpacing: 0, fontSize: 13 }}>{brandLabel || "your account"}</span>
      </div>
      {loadError && <div style={{ fontSize: 12, color: "#ef4444", marginBottom: 8 }}>Couldn't load your connected accounts. Reload the page to try again.</div>}

      {lines.map((l, i) => {
        const meta = platformMeta.find((p) => p.id === l.platform);
        const open = openFor === l.platform;
        const list = open ? choiceList({ platform: l.platform, dest, overrides }) : [];
        return (
          <div key={l.platform} style={{ paddingBottom: i < lines.length - 1 ? 10 : 0, marginBottom: i < lines.length - 1 ? 10 : 0, borderBottom: i < lines.length - 1 ? "1px solid var(--onyx-hairline-strong)" : "none" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div>
                <span style={{ fontSize: 13, color: "#94a3b8" }}>{meta?.icon} </span>
                <span style={{ fontSize: 13, fontWeight: 600, color: l.state === "none" ? "#ef4444" : "#4ade80" }}>{l.text}</span>
                {l.note && <span style={{ ...small, marginLeft: 8, color: "#fbbf24" }}>{l.note}</span>}
              </div>
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                {l.state === "none" && canConnect && (
                  <button data-tip="publish.connect" onClick={() => onConnect(l.platform)} style={{ padding: "7px 16px", borderRadius: 8, border: "none", background: canAutopost ? (meta?.color || "var(--btn-primary-grad)") : "#4dd0ff", color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
                    {canAutopost ? `Connect ${meta?.label}` : "Upgrade to Connect"}
                  </button>
                )}
                {l.canChoose && l.state === "none" && (
                  <button style={linkBtn} data-tip="publish.useAnother" aria-expanded={open} onClick={() => toggle(l.platform)}>
                    Use another account for this publish
                  </button>
                )}
                {l.canChoose && l.state !== "none" && (
                  <button style={linkBtn} data-tip="publish.changeDestination" aria-expanded={open} onClick={() => toggle(l.platform)}>
                    Change
                  </button>
                )}
              </div>
            </div>

            {open && (
              <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: 8, background: "var(--onyx-surface)", border: "1px solid var(--onyx-hairline-strong)" }}>
                {list.length === 0 && <div style={small}>No other accounts to choose from.</div>}
                {list.map((row) => {
                  const key = `${row.kind}:${row.id}`;
                  const editing = renaming?.key === key;
                  return (
                    <div key={key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "6px 0" }}>
                      <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", flex: 1, minWidth: 0 }}>
                        <input type="radio" name={`dest-${l.platform}`} checked={row.selected} onChange={() => { onChoose(l.platform, row); setOpenFor(null); }} />
                        <span style={{ fontSize: 13, color: "#e2e8f0", overflow: "hidden", textOverflow: "ellipsis" }}>{row.label}</span>
                        <span style={small}>{row.caption}</span>
                      </label>
                      {editing ? (
                        <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                          <input
                            data-tip="publish.nickname"
                            aria-label={`Name for ${row.label}`}
                            value={renaming.draft} maxLength={60} autoFocus
                            onChange={(e) => setRenaming({ key, draft: e.target.value })}
                            onKeyDown={(e) => { if (e.key === "Enter") saveName(row); if (e.key === "Escape") setRenaming(null); }}
                            style={{ background: "var(--onyx-bg-2)", border: "1px solid var(--onyx-hairline-strong)", color: "#e2e8f0", borderRadius: 6, padding: "4px 8px", fontSize: 12, width: 150 }}
                          />
                          <button style={linkBtn} disabled={busy} onClick={() => saveName(row)}>Save</button>
                          <button style={{ ...linkBtn, color: "#64748b" }} onClick={() => setRenaming(null)}>Cancel</button>
                        </span>
                      ) : (
                        <button style={linkBtn} data-tip="publish.nickname" onClick={() => { setRenaming({ key, draft: row.nickname || "" }); setRenameError(""); }}>Rename</button>
                      )}
                    </div>
                  );
                })}
                {renameError && <div style={{ fontSize: 12, color: "#ef4444", marginTop: 4 }}>{renameError}</div>}
                <div style={{ ...small, marginTop: 8 }}>This applies to this post only. Your brand's own accounts don't change.</div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
