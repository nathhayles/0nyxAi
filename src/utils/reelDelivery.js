// A cartoon or stick man reel takes minutes. Its box may be closed by then, or another reel opened. The editor that is
// open registers here, so the clips go into the reel as it is when they arrive, and never into a different reel.
let current = null;   // { reelId(), ready(), add(job, { boxClosed }) }

export const ELSEWHERE = "Your new reel is ready, but that reel is no longer open, so it was not added. The clips are in your Library.";

export function registerEditor(editor) {
  current = editor;
  return () => { if (current === editor) current = null; };
}

// The message has to show whichever page is open by then, so it does not use the editor's own toast.
function showNotice(message) {
  const box = document.createElement("div");
  box.setAttribute("role", "status");
  box.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:10001;max-width:min(440px,90vw);display:flex;gap:12px;align-items:center;padding:12px 16px;border-radius:10px;background:#121822;color:#e8edf5;border:1px solid #2b3442;font-size:13px";
  const close = document.createElement("button");
  close.textContent = "OK";
  close.style.cssText = "background:none;border:1px solid #2b3442;border-radius:6px;color:inherit;padding:4px 10px;cursor:pointer";
  close.onclick = () => box.remove();
  box.append(message, close);
  document.body.append(box);
}

// Called when a render is started. -> the function to hand the finished job to; true when it went into the reel.
export function claimReel(notify = showNotice) {
  const from = current, idThen = from?.reelId() || null;
  return (job, { boxClosed = false } = {}) => {
    const id = from?.reelId() || idThen;   // a new reel may only have got its id during the render
    const same = !!current && (current === from || (!!id && current.reelId() === id));   // the same reel, opened again, counts
    if (same && current.ready()) { current.add(job, { boxClosed }); return true; }
    notify(ELSEWHERE);
    return false;
  };
}
