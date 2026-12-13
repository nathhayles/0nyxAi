import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHistory } from "../src/utils/historyStack.js";

// Dragging or resizing text / B-roll on the preview canvas fires an UPDATE_CLIP on every mouse-move. Without a gesture
// id, each one was its own undo step. The id is made when the drag starts and rides on every move and on the mouse-up.
const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");

describe("canvas drag/resize of text and B-roll is one undo step", () => {
  test("updateFxClip and updateBrollClip accept a gesture id and put it on the UPDATE_CLIP action", () => {
    for (const name of ["updateFxClip", "updateBrollClip"]) {
      const m = src.match(new RegExp(`const ${name} = useCallback\\(\\(clipId, changes, gesture\\) => \\{\\s*dispatchWithHistory\\(\\{ type: "UPDATE_CLIP", clipId, changes, gesture \\}\\);`));
      assert.ok(m, `${name} must take (clipId, changes, gesture) and dispatch UPDATE_CLIP with it`);
    }
  });

  test("every canvas drag/resize start (text move, text resize, B-roll move, B-roll resize) makes its own gesture id", () => {
    for (const ref of ["fxDragRef", "brollDragRef"]) {
      const starts = src.match(new RegExp(`${ref}\\.current = \\{ type:"(?:move|resize)"[^\\n]*`, "g")) || [];
      assert.equal(starts.length, 2, `${ref}: expected a move start and a resize start`);
      for (const s of starts) assert.match(s, /gesture:newGestureId\(\)/, `drag start without a gesture id: ${s}`);
    }
  });

  test("every update sent while dragging, and the one on mouse-up, passes that same id", () => {
    const a = src.indexOf("function handleFxMouseMove"), b = src.indexOf("// ── Avatar video sync");
    const seg = src.slice(a, b);
    for (const fn of ["onFxUpdate", "onBrollUpdate"]) {
      const calls = seg.match(new RegExp(`${fn}\\?\\.\\(clipId,[\\s\\S]*?\\)(?=;)`, "g")) || [];
      assert.equal(calls.length, 3, `${fn}: expected 3 update calls (move, resize-move, mouse-up)`);
      for (const c of calls) assert.match(c, /\bgesture\)$/, `${fn} call without the gesture id: ${c}`);
    }
    // the id is read from the drag, not made again per event
    assert.doesNotMatch(seg, /newGestureId\(/);
  });

  test("there is no touch drag for text or B-roll on the canvas (mouse only), so nothing else needs an id", () => {
    assert.doesNotMatch(src, /onTouchStart|onTouchMove|touchstart/);
  });

  test("end to end: a drag (move events + mouse-up) records one undo step, a second drag a second", () => {
    const h = createHistory();
    let steps = 0;
    const dispatchWithHistory = (action) => { if (h.record(() => ({ n: ++steps }), action.gesture)) {/* recorded */} };
    const drag = (id) => { for (let i = 0; i < 100; i++) dispatchWithHistory({ type: "UPDATE_CLIP", gesture: id }); dispatchWithHistory({ type: "UPDATE_CLIP", gesture: id }); };
    drag("g-a"); drag("g-b");
    assert.equal(h.size, 2);
    // without an id every event is a step, which is the bug
    const h2 = createHistory(); for (let i = 0; i < 5; i++) h2.record(() => ({}), undefined);
    assert.equal(h2.size, 5);
  });
});
