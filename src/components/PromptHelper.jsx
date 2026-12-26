import React, { useState } from "react";
import { PROMPT_HELPER_GROUPS, hasPhrase, togglePhrase } from "../config/promptHelper.js";

// "Camera & lighting" picker shown under a prompt box. Tapping a term adds it
// to the prompt; tapping it again takes it out. Costs nothing.
export default function PromptHelper({ value, onChange, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ margin: "4px 0 8px" }} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        style={{ background: "transparent", border: "1px solid var(--onyx-hairline-strong)", borderRadius: 8, padding: "6px 12px", fontSize: 12, fontWeight: 600, color: "var(--onyx-cyan)", cursor: "pointer", fontFamily: "inherit" }}
      >
        🎥 Camera &amp; lighting {open ? "▴" : "▾"}
      </button>
      {open && (
        <div style={{ marginTop: 6, padding: 10, borderRadius: 10, border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-bg-2)" }}>
          {PROMPT_HELPER_GROUPS.map((group) => (
            <div key={group.id} style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--onyx-text-faint)", marginBottom: 4 }}>
                {group.label}{group.single ? " (pick one)" : ""}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {group.items.map((item) => {
                  const active = hasPhrase(value, item.phrase);
                  return (
                    <button
                      key={item.phrase}
                      type="button"
                      aria-pressed={active}
                      title={item.phrase}
                      onClick={() => onChange(togglePhrase(value, group, item.phrase))}
                      style={{ padding: "5px 10px", borderRadius: 20, fontSize: 12, cursor: "pointer", fontFamily: "inherit", border: `1px solid ${active ? "rgba(77,208,255,0.6)" : "var(--onyx-hairline-strong)"}`, background: active ? "rgba(77,208,255,0.14)" : "var(--onyx-surface)", color: active ? "#4dd0ff" : "var(--onyx-text-dim)" }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <a href="/learn/camera-glossary" target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "var(--onyx-cyan)" }}>What do these mean?</a>
        </div>
      )}
    </div>
  );
}
