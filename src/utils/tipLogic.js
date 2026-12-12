// Pure helpers for components/TipLayer.jsx (kept free of React so `node --test` can run them).

export const TIP_GAP = 8;        // px between the control and the tooltip
export const TIP_MARGIN = 8;     // px kept clear of the viewport edge
export const HOVER_DELAY_MS = 350;
export const TOUCH_HIDE_MS = 4000;

// Where to put a tooltip of size {w,h} for a control at `rect` inside `vp`.
// Prefers above the control; flips below if there is no room; clamps sideways.
export function computeTipPosition(rect, size, vp) {
  const roomAbove = rect.top - TIP_GAP - TIP_MARGIN;
  const placement = roomAbove >= size.h ? "top" : "bottom";
  const top = placement === "top" ? rect.top - TIP_GAP - size.h : rect.bottom + TIP_GAP;
  let left = rect.left + rect.width / 2 - size.w / 2;
  left = Math.max(TIP_MARGIN, Math.min(left, vp.width - size.w - TIP_MARGIN));
  return { top: Math.max(TIP_MARGIN, Math.min(top, vp.height - size.h - TIP_MARGIN)), left, placement };
}

// The nearest ancestor (or self) carrying a data-tip, from an event target.
export function tipTarget(el) {
  return el && typeof el.closest === "function" ? el.closest("[data-tip]") : null;
}

// How a control that carries a tip is rendered.
// A disabled <button> does not deliver pointer events in every browser (Firefox and
// Safari have historically swallowed them), so a tip placed on it would never show.
// For a disabled control the tip moves to a wrapping <span> and the button itself
// ignores the pointer (pointer-events: none), so the span receives the events.
// Enabled controls keep the tip on the button. Controls with no tip are left alone.
export function tipWrapping({ tip, disabled }) {
  if (!tip) return { wrap: false, wrapperTip: undefined, buttonTip: undefined, buttonPointerEvents: undefined };
  if (disabled) return { wrap: true, wrapperTip: tip, buttonTip: undefined, buttonPointerEvents: "none" };
  return { wrap: false, wrapperTip: undefined, buttonTip: tip, buttonPointerEvents: undefined };
}
