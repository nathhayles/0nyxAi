// Undo history for the editor, in which one GESTURE is one undo step. Pure and unit-tested
// (test/historyStack.test.js).
//
// A drag, a trim, a volume-point drag or a slider fires an event on every mouse-move (60 a second), and each one
// used to push a full copy of the timeline and scenes: one drag = dozens of undo steps, a deep copy per event,
// and the 50-step limit pushed real history out. Now every event of a gesture carries the same `gesture` id
// (made when the gesture starts), and only the first one records a step. Events with no id are one step each,
// exactly as before.
let counter = 0;
export const newGestureId = () => `g${Date.now().toString(36)}-${(counter++).toString(36)}`;

export function createHistory({ limit = 50 } = {}) {
  let past = [];
  let future = [];
  let lastGesture = null;
  return {
    get size() { return past.length; },
    get redoSize() { return future.length; },
    // makeSnapshot is only called when a step is actually recorded (a deep copy per mouse-move was the slow part).
    // -> true when a step was recorded
    record(makeSnapshot, gesture) {
      if (gesture && gesture === lastGesture) return false;
      past.push(makeSnapshot());
      if (past.length > limit) past.shift();
      future = [];
      lastGesture = gesture || null;
      return true;
    },
    // current = the state as it is now (it goes onto the redo stack). -> the state to go back to, or null
    undo(current) {
      lastGesture = null;
      if (!past.length) return null;
      const prev = past.pop();
      future.unshift(current);
      return prev;
    },
    redo(current) {
      lastGesture = null;
      if (!future.length) return null;
      const next = future.shift();
      past.push(current);
      return next;
    },
  };
}

// For range inputs and similar: one id from pointer-down to pointer-up. Keyboard changes (no pointer-down) have
// no id, so each key press is its own step.
export function createGestureTracker() {
  let current;
  const end = () => { current = undefined; };
  const tracker = {
    id: () => current,
    begin() {
      current = newGestureId();
      if (typeof window !== "undefined") {
        window.addEventListener("pointerup", end, { once: true });
        window.addEventListener("pointercancel", end, { once: true });
      }
    },
    end,
  };
  // spread onto an <input type="range">:  <input type="range" {...tracker.bind} onChange={...} />
  tracker.bind = { onPointerDown: () => tracker.begin(), onBlur: end };
  return tracker;
}
