import { useState, useRef, useLayoutEffect } from "react";
import { splitAsterisks } from "../utils/asterisks.js";

// Textarea with "@"-triggered autocomplete over the user's saved characters.
// Selecting a character inserts "@Name" as literal text — no separate
// "attach" control, per spec (tag resolution happens server-side at fal.ai
// submit time; see backend/lib/resolveTaggedEntities.js).
//
// Extracted out of StoryboardPanel.jsx (Reshoot Phase 2, 2026-09-01) so the
// Edit Video flow's reference-image UI can reuse the exact same @Tag
// mechanism instead of re-implementing it — same component, same matching
// regex as resolveTaggedEntities.js's TAG_RE, so a tag typed here resolves
// identically regardless of which page it was typed on.
export default function CharacterTagTextarea({ value, onChange, placeholder, onClick, characters, autocompleteDisabled, rows, style, highlightAsterisks }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [triggerPos, setTriggerPos] = useState(null);
  const taRef = useRef(null);
  const mirrorRef = useRef(null);
  const [mirrorStyle, setMirrorStyle] = useState(null);

  // highlightAsterisks: while the text has asterisks in it, the textarea's own
  // glyphs are hidden and a same-metrics copy of the text is drawn over it
  // (clicks pass through) with each asterisk bold red. A text-stroke does the
  // "bold": a heavier font weight would change glyph widths and drift the copy.
  const showMirror = !!highlightAsterisks && String(value || "").includes("*");
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!showMirror || !ta) { setMirrorStyle(null); return; }
    const cs = window.getComputedStyle(ta);
    setMirrorStyle({
      position: "absolute", top: 0, left: 0, pointerEvents: "none", overflow: "hidden", boxSizing: "border-box",
      width: ta.clientWidth + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth),
      height: ta.offsetHeight,
      fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight, lineHeight: cs.lineHeight,
      letterSpacing: cs.letterSpacing, wordSpacing: cs.wordSpacing, textAlign: cs.textAlign, textTransform: cs.textTransform, tabSize: cs.tabSize,
      paddingTop: cs.paddingTop, paddingRight: cs.paddingRight, paddingBottom: cs.paddingBottom, paddingLeft: cs.paddingLeft,
      borderStyle: "solid", borderColor: "transparent",
      borderTopWidth: cs.borderTopWidth, borderRightWidth: cs.borderRightWidth, borderBottomWidth: cs.borderBottomWidth, borderLeftWidth: cs.borderLeftWidth,
      color: cs.color, whiteSpace: "pre-wrap", overflowWrap: "break-word",
    });
  }, [showMirror, value, style]);
  const syncScroll = () => { if (mirrorRef.current && taRef.current) mirrorRef.current.scrollTop = taRef.current.scrollTop; };
  useLayoutEffect(syncScroll, [mirrorStyle, value]);

  const matches = open && !autocompleteDisabled
    ? characters.filter((c) => c.name.toLowerCase().includes(query.toLowerCase())).slice(0, 8)
    : [];

  const handleChange = (e) => {
    const text = e.target.value;
    const caret = e.target.selectionStart;
    onChange(text);

    // Textarea itself always stays editable (the model may still ignore any
    // @tags typed here, but nothing stops the user typing them by hand) --
    // autocompleteDisabled only suppresses the assisted popover below.
    if (autocompleteDisabled) {
      setOpen(false);
      return;
    }

    const upToCaret = text.slice(0, caret);
    const m = upToCaret.match(/@([A-Za-z0-9_]*)$/);
    if (m) {
      setOpen(true);
      setQuery(m[1]);
      setTriggerPos(caret - m[0].length);
    } else {
      setOpen(false);
    }
  };

  const selectCharacter = (name) => {
    if (triggerPos == null) return;
    // The inserted tag must be whitespace-free -- resolveTaggedEntities.js's
    // TAG_RE (/@([A-Za-z0-9_]+)/g) stops matching at the first space, so a
    // multi-word name like "Onyx Guide" inserted verbatim as "@Onyx Guide"
    // only ever captures "@Onyx" and silently fails to resolve. normalize()
    // strips whitespace before comparing, so stripping it here too (case is
    // irrelevant, normalize() lowercases both sides at resolve time) is
    // sufficient to match "Onyx Guide" via "@OnyxGuide".
    const tagName = name.replace(/\s+/g, "");
    const before = value.slice(0, triggerPos);
    const after = value.slice(triggerPos + 1 + query.length);
    const next = `${before}@${tagName} ${after}`;
    onChange(next);
    setOpen(false);
    requestAnimationFrame(() => {
      if (taRef.current) {
        const pos = before.length + tagName.length + 2;
        taRef.current.focus();
        taRef.current.setSelectionRange(pos, pos);
      }
    });
  };

  return (
    <div style={{ position: "relative" }}>
      <textarea
        ref={taRef}
        placeholder={placeholder}
        value={value}
        onChange={handleChange}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onClick={onClick}
        rows={rows}
        onScroll={showMirror ? syncScroll : undefined}
        style={showMirror ? { ...style, WebkitTextFillColor: "transparent" } : style}
      />
      {showMirror && mirrorStyle && (
        <div ref={mirrorRef} aria-hidden="true" data-asterisk-mirror style={mirrorStyle}>
          {splitAsterisks(value).map((p, i) => p.hot
            ? <span key={i} style={{ color: "#ef4444", fontWeight: 700, WebkitTextStroke: "0.8px #ef4444" }}>{p.text}</span>
            : <span key={i}>{p.text}</span>)}
          {/* a trailing newline needs a line of its own, as in the textarea */}
          {String(value).endsWith("\n") ? "\u200b" : null}
        </div>
      )}
      {open && matches.length > 0 && (
        <div
          style={{
            position: "absolute", zIndex: 20, top: "100%", left: 0, right: 0,
            background: "var(--onyx-surface)", border: "1px solid rgba(255,255,255,0.12)",
            borderRadius: 8, marginTop: 2, maxHeight: 160, overflowY: "auto",
            boxShadow: "0 4px 16px rgba(0,0,0,0.4)",
          }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {matches.map((c) => (
            <div
              key={c.id}
              onClick={() => selectCharacter(c.name)}
              style={{ padding: "6px 10px", fontSize: 12, cursor: "pointer" }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.08)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              @{c.name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
