import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { tipText } from "../data/tooltips.js";
import { computeTipPosition, tipTarget, HOVER_DELAY_MS, TOUCH_HIDE_MS } from "../utils/tipLogic.js";

// One tooltip for the whole app. Any control with data-tip="<id>" (copy in
// src/data/tooltips.js) gets it:
//   mouse   hover (short delay) / leave
//   keyboard focus / blur
//   touch   tap opens it for a few seconds. The tap still reaches the control,
//           so a tap on a button does what the button does as well.
//   Escape  closes it
// The tooltip is a role="tooltip" element; while it is open the control gets
// aria-describedby pointing at it, so screen readers read it as the control's
// description. It is portalled to <body>, so clipped editor panels don't cut it off.
const TIP_ID = "onyx-tip";

export default function TipLayer() {
  const [tip, setTip] = useState(null);           // { text, rect }
  const [pos, setPos] = useState(null);
  const bubbleRef = useRef(null);
  const targetRef = useRef(null);
  const timers = useRef({ show: null, hide: null });

  const close = useCallback(() => {
    clearTimeout(timers.current.show); clearTimeout(timers.current.hide);
    targetRef.current?.removeAttribute("aria-describedby");
    targetRef.current = null;
    setTip(null); setPos(null);
  }, []);

  const open = useCallback((el) => {
    const text = tipText(el.getAttribute("data-tip"));
    if (!text) return;
    targetRef.current?.removeAttribute("aria-describedby");
    targetRef.current = el;
    el.setAttribute("aria-describedby", TIP_ID);
    setTip({ text, rect: el.getBoundingClientRect() });
  }, []);

  useEffect(() => {
    const onOver = (e) => {
      if (e.pointerType === "touch") return;
      const el = tipTarget(e.target);
      if (!el || el === targetRef.current) return;
      clearTimeout(timers.current.show);
      timers.current.show = setTimeout(() => open(el), HOVER_DELAY_MS);
    };
    const onOut = (e) => {
      if (e.pointerType === "touch") return;
      const el = tipTarget(e.target);
      if (!el || el.contains(e.relatedTarget)) return;
      close();
    };
    // Keyboard focus only: a mouse click also focuses the control, and must not re-open the tip.
    const onFocus = (e) => { const el = tipTarget(e.target); if (el && el.matches(":focus-visible")) open(el); };
    const onBlur = (e) => { if (tipTarget(e.target)) close(); };
    const onDown = (e) => {
      if (e.pointerType !== "touch") { close(); return; }
      const el = tipTarget(e.target);
      if (!el) { close(); return; }
      open(el);
      clearTimeout(timers.current.hide);
      timers.current.hide = setTimeout(close, TOUCH_HIDE_MS);
    };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
    };
  }, [open, close]);
  useEffect(() => close, [close]);       // unmount: clear timers and aria-describedby

  // Place the bubble once it has a size.
  useEffect(() => {
    if (!tip || !bubbleRef.current) return;
    const b = bubbleRef.current.getBoundingClientRect();
    setPos(computeTipPosition(tip.rect, { w: b.width, h: b.height }, { width: window.innerWidth, height: window.innerHeight }));
  }, [tip]);

  if (!tip) return null;
  return createPortal(
    <div
      id={TIP_ID}
      role="tooltip"
      ref={bubbleRef}
      style={{
        position: "fixed", top: pos ? pos.top : 0, left: pos ? pos.left : 0, zIndex: 10000,
        maxWidth: 260, padding: "7px 10px", borderRadius: 8, fontSize: 12, lineHeight: 1.4,
        background: "rgba(10,14,22,0.97)", color: "#f1f5fb", border: "0.5px solid rgba(255,255,255,0.18)",
        boxShadow: "0 6px 20px rgba(0,0,0,0.4)", pointerEvents: "none",
        visibility: pos ? "visible" : "hidden",
      }}
    >
      {tip.text}
    </div>,
    document.body
  );
}
