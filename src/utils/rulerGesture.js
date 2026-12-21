// The ruler's pointer rules, pure so they are unit-tested (test/rulerGesture.test.js).
const CLICK_PX = 4; // moving less than this is a click, not a drag

// Seconds under a pointer: the scroll container's left edge and its scroll
// are counted, and the result stays inside the timeline.
export function secondsAtX({ clientX, left, scrollLeft, zoom, totalSec }) {
  return Math.max(0, Math.min(totalSec, (clientX - left + scrollLeft) / zoom));
}

// A click jumps the playhead, a drag scrubs it. Only Shift+drag also sets the
// loop region: a plain drag used to leave one behind every time.
// -> { scrubTo, loop: [in, out] | null }
export function rulerDrag({ startSec, endSec, movedPx, shiftKey }) {
  const dragged = Math.abs(movedPx) > CLICK_PX;
  const loop = shiftKey && dragged ? [Math.min(startSec, endSec), Math.max(startSec, endSec)] : null;
  return { scrubTo: endSec, loop };
}
