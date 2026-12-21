import { cloneElement, createElement } from "react";
import { tipWrapping } from "../utils/tipLogic.js";

// Gives a control its help tip (data-tip="<id>", copy in data/tooltips.js) in a way that
// still works while the control is disabled.
//
//   <TipWrap tip="create.generate"><button disabled={!ok} .../></TipWrap>
//
// Enabled: the tip is put on the control itself.
// Disabled: some browsers (Firefox, Safari) don't deliver pointer events to a disabled
// control, so the tip would never show. The control is then wrapped in a <span> that
// carries the tip, and the control ignores the pointer so the span gets the events.
// `disabled` is read from the control itself, so it is stated once. `wrapperStyle`
// adjusts the wrapper's layout (e.g. { display: "block", width: "100%" }).
// This is a plain .js module (createElement, no JSX) so node tests can render it.
export default function TipWrap({ tip, children, wrapperStyle }) {
  if (!tip) return children;
  const w = tipWrapping({ tip, disabled: !!children.props.disabled });
  if (!w.wrap) return cloneElement(children, { "data-tip": w.buttonTip });
  const inner = cloneElement(children, { style: { ...(children.props.style || {}), pointerEvents: w.buttonPointerEvents } });
  return createElement("span", { "data-tip": w.wrapperTip, style: { display: "inline-flex", flexShrink: 0, ...(wrapperStyle || {}) } }, inner);
}
