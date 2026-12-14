import { normalizeTransition } from "./transitions.js";

export const WHIP_PAN_MAX_DUR = 0.25; // keep equal to the backend's

// ffmpeg radial: B is revealed clockwise from 12 o'clock; at progress p the revealed angle is 360 * p.
export function radialMask(p) {
  const deg = Math.round(Math.min(1, Math.max(0, p)) * 3600) / 10;
  return `conic-gradient(from 0deg at 50% 50%, #000 0deg, #000 ${deg}deg, transparent ${deg}deg)`;
}

// Size in px of one block at progress p: 1 at both ends (a sharp picture), largest in the middle.
export function pixelBlock(p, w, h) {
  const peak = Math.max(2, Math.round(Math.min(w, h) / 8));
  const tri = 1 - Math.abs(2 * Math.min(1, Math.max(0, p)) - 1);
  return Math.max(1, Math.round(1 + (peak - 1) * tri));
}

function setMask(el, value) {
  el.style.webkitMaskImage = value;
  el.style.maskImage = value;
}

// Where a picture of size mediaW x mediaH is drawn inside a box (CSS object-fit, centred). The editor's slots
// are contain, so a 9:16 clip on a 16:9 canvas keeps its bars instead of being stretched.
export function fitRect(fit, boxW, boxH, mediaW, mediaH) {
  if (!(mediaW > 0) || !(mediaH > 0)) return { x: 0, y: 0, w: boxW, h: boxH };
  let s;
  switch (fit) {
    case "contain": s = Math.min(boxW / mediaW, boxH / mediaH); break;
    case "cover": s = Math.max(boxW / mediaW, boxH / mediaH); break;
    case "none": s = 1; break;
    case "scale-down": s = Math.min(1, Math.min(boxW / mediaW, boxH / mediaH)); break;
    default: return { x: 0, y: 0, w: boxW, h: boxH }; // "fill": stretched, which is the CSS default
  }
  const w = mediaW * s, h = mediaH * s;
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h };
}

const naturalSize = (m) => m.tagName === "VIDEO" ? [m.videoWidth, m.videoHeight] : m.tagName === "IMG" ? [m.naturalWidth, m.naturalHeight] : [m.width, m.height];
const hasPicture = (m) => { const [w, h] = naturalSize(m); return w > 0 && h > 0 && (m.tagName !== "VIDEO" || m.readyState >= 2); };

// The picture a slot is SHOWING. A slot holds an <img> and a <video> and hides the one it is not using
// (display: none), so the first one in the DOM is often the hidden one. Takes the first that is displayed
// and has a picture; the element itself when it is a picture.
export function visibleMedia(el) {
  if (!el) return null;
  const shown = (m) => { const cs = getComputedStyle(m); return cs.display !== "none" && cs.visibility !== "hidden" && hasPicture(m); };
  if (/^(VIDEO|IMG|CANVAS)$/.test(el.tagName)) return shown(el) ? el : null;
  return [...el.querySelectorAll("video, img, canvas")].find(shown) || null;
}

// During a transition the INCOMING slot must be on top, and anything drawn over the pictures (a pixelize
// canvas, the fade-to-black/white sheet) above both. The editor's two upload slots are both z-index 10,
// so the later one in the page always covered the other: a transition into the first slot played behind
// the second, and overlays at z-index 5 were hidden under both. The original z-index is kept on the
// element and put back when the transition ends (or when the next one starts, if this one was cut short).
function lower(el) {
  if (el.dataset.transitionZ !== undefined) { el.style.zIndex = el.dataset.transitionZ; delete el.dataset.transitionZ; }
}
function raise(el, z) {
  if (el.dataset.transitionZ === undefined) el.dataset.transitionZ = el.style.zIndex;
  el.style.zIndex = String(z);
}
const zOf = (el) => parseInt(getComputedStyle(el).zIndex, 10) || 0;

// Calls draw(progress 0..1) every frame for `seconds`, then done().
function runFrames(seconds, draw, done) {
  const start = performance.now();
  function frame(now) {
    const p = Math.min(1, (now - start) / (seconds * 1000));
    draw(p);
    if (p < 1) requestAnimationFrame(frame); else done();
  }
  requestAnimationFrame(frame);
}

// Simulates the export-side transition (backend lib/transitionsJoin.js) using CSS transforms/opacity for the live in-editor
// scrub/playback preview. This is an approximation, not a pixel match --
// pixelize (a canvas overlay) and radial (a conic mask) are drawn
// frame by frame; dissolve is the only type that falls back to a plain fade here.
// Setting a CSS "from" state and starting a transition to its "to" state in
// the same single requestAnimationFrame callback is a known browser gotcha:
// the browser can coalesce both style writes into one paint, since the
// "from" state was never actually flushed to the screen -- the transition
// then has nothing to interpolate from and jumps straight to the end state,
// looking exactly like an instant cut. A nested (double) rAF forces a real
// paint of the "from" state before the transition + "to" state are applied.
// Confirmed live 2026-08-29: every transition type was resolving instantly
// despite a real configured duration, traced to this exact single-rAF gap.
export function doubleRAF(fn) {
  requestAnimationFrame(() => requestAnimationFrame(fn));
}

export function applyTransition(rawType, rawDirection, duration, cur, nxt, onDoneRaw) {
  const { type, direction } = normalizeTransition(rawType, rawDirection);
  lower(cur); lower(nxt); // a transition that was cut short may have left them raised
  const top = Math.max(zOf(cur), zOf(nxt));
  const overlayZ = top + 4;
  raise(nxt, top + 2);
  const onDone = () => { lower(nxt); onDoneRaw(); };
  // Whip pan is capped short in the export whatever duration is chosen (WHIP_PAN_MAX_DUR in
  // backend lib/transitionsJoin.js: a long whip pan is just a slow blurry slide), so it is here too.
  const DUR = type === "whippan" ? Math.min(Math.min(Math.max(duration || 0.5, 0.2), 2), WHIP_PAN_MAX_DUR) : Math.min(Math.max(duration || 0.5, 0.2), 2);
  nxt.style.visibility = "visible";
  nxt.style.transform = "";
  cur.style.transform = "";

  if (type === "cut") {
    nxt.style.opacity = "1";
    nxt.style.transition = "";
    cur.style.visibility = "hidden";
    cur.style.opacity = "0";
    cur.style.transition = "";
    onDone();
    return;
  }
  if (type === "slide") {
    const axis = (direction === "up" || direction === "down") ? "Y" : "X";
    const sign = (direction === "left" || direction === "up") ? 1 : -1;
    nxt.style.opacity = "1";
    nxt.style.transform = `translate${axis}(${sign * 100}%)`;
    nxt.style.transition = "";
    cur.style.transition = "";
    doubleRAF(() => {
      nxt.style.transition = `transform ${DUR}s ease`;
      nxt.style.transform = `translate${axis}(0)`;
      cur.style.transition = `transform ${DUR}s ease`;
      cur.style.transform = `translate${axis}(${-sign * 100}%)`;
      setTimeout(() => {
        cur.style.visibility = "hidden";
        cur.style.opacity = "0";
        cur.style.transform = "";
        cur.style.transition = "";
        nxt.style.transform = "";
        nxt.style.transition = "";
        onDone();
      }, DUR * 1000 + 30);
    });
    return;
  }
  if (type === "whippan") {
    // Same directional slide as "slide" above, plus a brief blur pulse at
    // the midpoint (both frames overlapping) to approximate the real
    // export's motion-streak effect (whipPanFilterComplex() in render.js,
    // built from tmix-based directional motion blur). Not pixel-matched --
    // just distinct enough from plain Slide to read as "faster + blurred."
    const axis = (direction === "up" || direction === "down") ? "Y" : "X";
    const sign = (direction === "left" || direction === "up") ? 1 : -1;
    nxt.style.opacity = "1";
    nxt.style.transform = `translate${axis}(${sign * 100}%)`;
    nxt.style.filter = "blur(0px)";
    nxt.style.transition = "";
    cur.style.filter = "blur(0px)";
    cur.style.transition = "";
    doubleRAF(() => {
      nxt.style.transition = `transform ${DUR}s ease, filter ${DUR}s ease`;
      nxt.style.transform = `translate${axis}(0)`;
      cur.style.transition = `transform ${DUR}s ease, filter ${DUR}s ease`;
      cur.style.transform = `translate${axis}(${-sign * 100}%)`;
      setTimeout(() => { cur.style.filter = "blur(10px)"; nxt.style.filter = "blur(10px)"; }, DUR * 400);
      setTimeout(() => { cur.style.filter = "blur(0px)"; nxt.style.filter = "blur(0px)"; }, DUR * 700);
      setTimeout(() => {
        cur.style.visibility = "hidden";
        cur.style.opacity = "0";
        cur.style.transform = "";
        cur.style.filter = "";
        cur.style.transition = "";
        nxt.style.transform = "";
        nxt.style.filter = "";
        nxt.style.transition = "";
        onDone();
      }, DUR * 1000 + 30);
    });
    return;
  }
  if (type === "wipe") {
    // Empirically verified against real ffmpeg xfade output 2026-08-29: "left"
    // means the incoming frame is revealed growing from the right edge toward
    // the left (i.e. clipped from the left initially), matching ffmpeg's real
    // wipeleft/wiperight direction -- up/down already matched without change.
    const clipFrom = { left: "inset(0 0 0 100%)", right: "inset(0 100% 0 0)", up: "inset(100% 0 0 0)", down: "inset(0 0 100% 0)" }[direction] || "inset(0 0 0 100%)";
    nxt.style.opacity = "1";
    nxt.style.clipPath = clipFrom;
    nxt.style.transition = "";
    doubleRAF(() => {
      nxt.style.transition = `clip-path ${DUR}s ease`;
      nxt.style.clipPath = "inset(0 0 0 0)";
      setTimeout(() => {
        cur.style.visibility = "hidden";
        cur.style.opacity = "0";
        nxt.style.clipPath = "";
        nxt.style.transition = "";
        onDone();
      }, DUR * 1000 + 30);
    });
    return;
  }
  if (type === "zoom") {
    // The real export (xfade zoomin) keeps zooming into the current clip while the next one arrives in the
    // second half of the window, so at the middle you still see the current clip, close up.
    nxt.style.opacity = "0";
    nxt.style.transition = "";
    cur.style.transition = "";
    doubleRAF(() => {
      cur.style.transition = `transform ${DUR}s ease-in, opacity ${DUR / 2}s ease ${DUR / 2}s`;
      cur.style.transform = "scale(1.6)";
      cur.style.opacity = "0";
      nxt.style.transition = `opacity ${DUR / 2}s ease ${DUR / 2}s`;
      nxt.style.opacity = "1";
      setTimeout(() => {
        cur.style.visibility = "hidden";
        cur.style.opacity = "0";
        cur.style.transform = "";
        cur.style.transition = "";
        nxt.style.transition = "";
        onDone();
      }, DUR * 1000 + 30);
    });
    return;
  }
  if (type === "blur") {
    nxt.style.opacity = "0";
    nxt.style.filter = "blur(24px)";
    cur.style.transition = "";
    doubleRAF(() => {
      cur.style.transition = `opacity ${DUR}s ease, filter ${DUR}s ease`;
      cur.style.filter = "blur(24px)";
      cur.style.opacity = "0";
      nxt.style.transition = `opacity ${DUR}s ease, filter ${DUR}s ease`;
      nxt.style.opacity = "1";
      nxt.style.filter = "blur(0px)";
      setTimeout(() => {
        cur.style.visibility = "hidden";
        cur.style.opacity = "0";
        cur.style.filter = "";
        cur.style.transition = "";
        nxt.style.filter = "";
        nxt.style.transition = "";
        onDone();
      }, DUR * 1000 + 30);
    });
    return;
  }
  if (type === "circle") {
    nxt.style.opacity = "1";
    nxt.style.clipPath = "circle(0% at 50% 50%)";
    nxt.style.transition = "";
    doubleRAF(() => {
      nxt.style.transition = `clip-path ${DUR}s ease`;
      nxt.style.clipPath = "circle(75% at 50% 50%)";
      setTimeout(() => {
        cur.style.visibility = "hidden";
        cur.style.opacity = "0";
        nxt.style.clipPath = "";
        nxt.style.transition = "";
        onDone();
      }, DUR * 1000 + 30);
    });
    return;
  }
  if (type === "fadeblack" || type === "fadewhite") {
    const overlayColor = type === "fadeblack" ? "#000" : "#fff";
    cur.style.transition = "";
    nxt.style.opacity = "0";
    const overlay = document.createElement("div");
    overlay.style.cssText = `position:absolute;inset:0;background:${overlayColor};opacity:0;z-index:${overlayZ};pointer-events:none;`;
    cur.parentElement.appendChild(overlay);
    doubleRAF(() => {
      overlay.style.transition = `opacity ${DUR / 2}s ease`;
      overlay.style.opacity = "1";
      setTimeout(() => {
        cur.style.visibility = "hidden";
        nxt.style.opacity = "1";
        overlay.style.opacity = "0";
        setTimeout(() => {
          overlay.remove();
          onDone();
        }, DUR * 500 + 30);
      }, DUR * 500 + 30);
    });
    return;
  }
  if (type === "radial") {
    // ffmpeg's radial: the next clip is revealed by a clockwise sweep from 12 o'clock around the centre.
    // Driven frame by frame (a conic-gradient mask cannot be transitioned), linear like xfade's progress.
    nxt.style.opacity = "1";
    setMask(nxt, radialMask(0));
    runFrames(DUR, (p) => setMask(nxt, radialMask(p)), () => {
      cur.style.visibility = "hidden";
      cur.style.opacity = "0";
      setMask(nxt, "");
      onDone();
    });
    return;
  }
  if (type === "pixelize") {
    // ffmpeg's pixelize: both clips go blocky and blend, the blocks growing to the middle of the window and
    // shrinking again. Drawn on a canvas laid over the two clips: each clip is drawn the way the slot shows it
    // (the picture that is visible, with its object-fit, bars included), then drawn tiny and scaled up with
    // smoothing off, the next clip fading in over the current one.
    const parent = cur.parentElement;
    const a = visibleMedia(cur), b = visibleMedia(nxt);
    if (!parent || !a || !b) { fadeFallback(); return; }
    const pr = parent.getBoundingClientRect();
    const w = Math.max(2, Math.round(pr.width || 360)), h = Math.max(2, Math.round(pr.height || 640));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.dataset.transitionOverlay = "pixelize";
    canvas.style.cssText = `position:absolute;inset:0;width:100%;height:100%;z-index:${overlayZ};pointer-events:none;`;
    parent.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    const layer = document.createElement("canvas"); layer.width = w; layer.height = h;
    const small = document.createElement("canvas");
    // the picture, as the slot shows it, on a black frame
    const paint = (lctx, media) => {
      const mr = media.getBoundingClientRect(), k = w / (pr.width || w);
      const box = { x: (mr.left - pr.left) * k, y: (mr.top - pr.top) * k, w: mr.width * k, h: mr.height * k };
      const [mw, mh] = naturalSize(media);
      const r = fitRect(getComputedStyle(media).objectFit, box.w, box.h, mw, mh);
      lctx.fillStyle = "#000"; lctx.fillRect(0, 0, w, h);
      lctx.drawImage(media, box.x + r.x, box.y + r.y, r.w, r.h);
    };
    nxt.style.opacity = "0";
    runFrames(DUR, (p) => {
      const block = pixelBlock(p, w, h);
      small.width = Math.max(1, Math.ceil(w / block)); small.height = Math.max(1, Math.ceil(h / block));
      const sctx = small.getContext("2d"), lctx = layer.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, w, h);
      for (const [media, alpha] of [[a, 1], [b, p]]) {
        try {
          paint(lctx, media);
          sctx.drawImage(layer, 0, 0, small.width, small.height);
          ctx.globalAlpha = alpha;
          ctx.drawImage(small, 0, 0, small.width, small.height, 0, 0, w, h);
        } catch { /* media not decoded yet: skip this frame */ }
      }
      ctx.globalAlpha = 1;
    }, () => {
      canvas.remove();
      cur.style.visibility = "hidden";
      cur.style.opacity = "0";
      nxt.style.opacity = "1";
      onDone();
    });
    return;
  }
  // fade / dissolve (no closer CSS approximation) — plain fade
  fadeFallback();
  function fadeFallback() {
  nxt.style.opacity = "0";
  doubleRAF(() => {
    nxt.style.transition = `opacity ${DUR}s ease`;
    nxt.style.opacity = "1";
    cur.style.transition = `opacity ${DUR}s ease`;
    cur.style.opacity = "0";
    setTimeout(() => {
      cur.style.visibility = "hidden";
      cur.style.opacity = "0";
      cur.style.transition = "";
      nxt.style.transition = "";
      onDone();
    }, DUR * 1000 + 30);
  });
  }
}
