import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { WELCOME_VIDEO } from "../utils/helpVideos.js";
import { shouldShowWelcome } from "../utils/welcome.js";
import { useMediaUrl } from "../hooks/useMediaUrl.js";

const SEEN = "onyx-welcome-seen";

export default function WelcomeVideo() {
  const [open, setOpen] = useState(false);
  const [never, setNever] = useState(false);
  const media = useMediaUrl();

  useEffect(() => {
    let live = true;
    import("../supabaseClient").then(async ({ supabase }) => {
      const { data } = await supabase.auth.getSession();
      let seen = false;
      try { seen = !!sessionStorage.getItem(SEEN); } catch { /* storage blocked: show it */ }
      if (live && shouldShowWelcome(data.session?.user, { seen, search: window.location.search })) setOpen(true);
    });
    return () => { live = false; };
  }, []);

  if (!open) return null;

  const close = async () => {
    setOpen(false);
    try { sessionStorage.setItem(SEEN, "1"); } catch { /* ignore */ }
    if (!never) return;
    const { supabase } = await import("../supabaseClient");
    await supabase.auth.updateUser({ data: { welcome_hidden: true } });
  };

  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div role="dialog" aria-modal="true" aria-label="Welcome to Onyx Reelz" style={{ width: 360, maxWidth: "100%", maxHeight: "94vh", overflow: "auto", background: "var(--onyx-surface,#121822)", color: "var(--onyx-text,#e8edf5)", border: "1px solid var(--onyx-hairline-strong,#2b3442)", borderRadius: 14, padding: 16, textAlign: "center" }}>
        <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 10 }}>Welcome to Onyx Reelz</div>
        <video src={media(WELCOME_VIDEO.src)} poster={media(WELCOME_VIDEO.poster)} controls playsInline preload="none" style={{ width: "100%", maxHeight: "62vh", borderRadius: 10, background: "#000" }} />
        <label style={{ display: "flex", gap: 8, justifyContent: "center", alignItems: "center", margin: "12px 0", fontSize: 13 }}>
          <input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} />
          Don't show this again
        </label>
        <button className="btn-primary" onClick={close} style={{ width: "100%" }}>Get started</button>
      </div>
    </div>,
    document.body
  );
}
