// VoiceOverPanel.jsx
// Per-scene voiceover panel with full browsable voice catalog, filters, and preview.
// Keeps the scene list + apply-to-scene/apply-to-all actions from the original panel.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useVoiceoverEngine, STANDARD_VOICES, GOOGLE_LANGUAGES, normalizeNarrationText, isSceneFullyCharacterVoiced, sceneCharacterVoiceNames } from "../hooks/useVoiceoverEngine.js";
import { getAuthHeaders } from "../utils/auth.js";
import HelpTooltip from "./HelpTooltip.jsx";
import { voiceIsInVideo } from "../utils/lipSyncState.js";
import ReportOutputButton from "./ReportOutputButton.jsx";
import { isGeneratedVoiceoverUrl } from "../utils/reportOutput.js";
import useAmbassador from "../hooks/useAmbassador.js";
import { ambassadorFeatures, ambassadorUsageSummary, isPremiumVoice, isVoiceFreeForAmbassador, premiumVoiceCredits, FREE_FOR_YOU } from "../utils/ambassador.js";
import { DEFAULT_VOICE } from "../utils/defaultVoice.js";
import { savedOpenAiVoiceLabel } from "../utils/openaiVoiceMap.js";

// Voice names that get a "Popular" badge (Premium tab)
const POPULAR_VOICE_NAMES = new Set(["Natasha", "Aaron"]);

const SELECT_STYLE = {
  width: "100%",
  marginTop: 4,
  background: "var(--onyx-bg-2)",
  border: "1px solid var(--onyx-hairline-strong)",
  color: "var(--onyx-text)",
  borderRadius: 4,
  padding: "6px 8px",
  fontSize: 11,
};

const LABEL_STYLE = { fontSize: 11, color: "var(--onyx-text-dim)", display: "block" };

// Badge base — shared chip look, theme-aware background
const BADGE_BASE = {
  fontSize: 9, fontWeight: 700, padding: "1px 5px", borderRadius: 3,
  letterSpacing: "0.04em", textTransform: "uppercase",
  background: "var(--chip-bg-strong)", border: "1px solid var(--onyx-hairline-strong)",
};

// Google tier quality badges — Chirp3-HD gets teal highlight, rest use muted tones
const GOOGLE_TIER_BADGE = {
  "Chirp3-HD": { ...BADGE_BASE, color: "var(--onyx-cyan)",    border: "1px solid var(--onyx-cyan)" },
  "Chirp-HD":  { ...BADGE_BASE, color: "var(--onyx-cyan)"    },
  "Studio":    { ...BADGE_BASE, color: "var(--onyx-amber)"   },
  "Neural2":   { ...BADGE_BASE, color: "var(--onyx-success)" },
  "Wavenet":   { ...BADGE_BASE, color: "var(--onyx-success)" },
  "Standard":  { ...BADGE_BASE, color: "var(--onyx-text-mute)", background: "transparent", border: "1px solid var(--onyx-hairline)" },
};

// Generic display labels — never expose underlying provider tier names to the user
const TIER_DISPLAY_LABEL = {
  "Wavenet": "Standard+",
  "Chirp3-HD": "Premium HD",
};

// Scene-row status text: takes the remaining width next to "Scene N" and
// wraps onto more lines instead of overflowing.
const statusStyle = { fontSize: 10, lineHeight: 1.35, minWidth: 0, flex: "0 1 auto", textAlign: "right", overflowWrap: "anywhere" };

export default function VoiceOverPanel({
  scenes = [],
  setScenes,
  voiceoverVolume,
  setVoiceoverVolume,
  generatingVoiceoverScenes,
  setGeneratingVoiceoverScenes,
  onSave,
}) {
  const safeScenes = Array.isArray(scenes) ? scenes : [];

  const [selectedSceneIndex, setSelectedSceneIndex] = useState(0);
  const [selectedVoiceId, setSelectedVoiceId] = useState(DEFAULT_VOICE.voiceId);
  const [speed, setSpeed] = useState(1);

  // Two user-facing tiers: "standard" (OpenAI + Google Standard/WaveNet) and "premium" (ElevenLabs + Google Chirp3-HD)
  const [voiceTier, setVoiceTier] = useState("standard");
  // Ambassador accounts: every voice is available. Free ones for them
  // (Standard; Chirp 3 HD for Pro) come out of their monthly voiceover
  // minutes and are marked "Free for you"; the others show their normal
  // credit price. The minutes shown are their monthly ambassador pool.
  const { ambassador, refresh: refreshAmbassador } = useAmbassador();
  const ambF = ambassadorFeatures(ambassador);
  const premiumAllowed = ambF.premiumVoices;
  const ambUsage = ambassadorUsageSummary(ambassador);
  useEffect(() => { if (!premiumAllowed) setVoiceTier("standard"); }, [premiumAllowed]);
  // Language selector — applies to Google voices in both tiers
  const [googleLanguage, setGoogleLanguage] = useState("en-US");
  // Sub-filters
  const [filterGender, setFilterGender] = useState("all");
  const [filterAccent, setFilterAccent] = useState("all");
  const [filterLanguage, setFilterLanguage] = useState("all");
  const [filterSearch, setFilterSearch] = useState("");

  // The filter block scrolls away with the list (see the layout comment in
  // the JSX). filtersScrolledAway only toggles the visibility of the ⚙
  // "back to filters" button, which is always laid out, so scrolling never
  // changes any element's height.
  const [filtersScrolledAway, setFiltersScrolledAway] = useState(false);
  const scrollContentRef = useRef(null);
  const filtersRef = useRef(null);

  // Remembers the volume level to restore on unmute -- voiceoverVolume itself
  // becomes 0 while muted, so this is the only place the pre-mute level lives.
  const lastVoiceoverVolumeRef = useRef(voiceoverVolume > 0 ? voiceoverVolume : 100);
  useEffect(() => {
    if (voiceoverVolume > 0) lastVoiceoverVolumeRef.current = voiceoverVolume;
  }, [voiceoverVolume]);

  // Favorites
  const [favorites, setFavorites] = useState(new Set()); // Set of "provider:voice_id"
  const [showFavOnly, setShowFavOnly] = useState(false);

  // Fetched to compute the per-row "Using [Name]'s voice" labels and the
  // proactive "your selection won't apply here" note below --
  // same fetch StoryboardPanel.jsx already does independently for its own
  // @tag autocomplete/chip display, not shared state between the two panels.
  const [characters, setCharacters] = useState([]);
  useEffect(() => {
    (async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch("/api/characters", { headers });
        const data = await res.json();
        setCharacters(data.characters || []);
      } catch (e) {
        console.error("[VoiceOverPanel] failed to load characters:", e);
      }
    })();
  }, []);

  useEffect(() => {
    getAuthHeaders().then(headers =>
      fetch("/api/tts/favorites", { headers })
        .then(r => r.json())
        .then(data => {
          if (data.favorites) {
            setFavorites(new Set(data.favorites.map(f => `${f.provider}:${f.voice_id}`)));
          }
        })
        .catch(() => {})
    );
  }, []);

  function voiceProvider(voice) {
    return voice.provider || (voiceTier === "premium" ? "elevenlabs" : "google");
  }

  function toggleFavorite(e, voice) {
    e.stopPropagation();
    const provider = voiceProvider(voice);
    const key = `${provider}:${voice.id}`;
    const starred = favorites.has(key);
    setFavorites(prev => {
      const next = new Set(prev);
      if (starred) next.delete(key); else next.add(key);
      return next;
    });
    getAuthHeaders().then(headers => {
      if (starred) {
        fetch(`/api/tts/favorites?voice_id=${encodeURIComponent(voice.id)}&provider=${encodeURIComponent(provider)}`, {
          method: "DELETE",
          headers,
        }).catch(() => {});
      } else {
        fetch("/api/tts/favorites", {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ voice_id: voice.id, provider }),
        }).catch(() => {});
      }
    });
  }

  const {
    loading, status,
    premiumVoices, premiumVoicesLoading, premiumVoicesError, fetchPremiumVoices,
    googleVoices, googleVoicesLoading, googleVoicesError, fetchGoogleVoices,
    googlePremiumVoices, googlePremiumVoicesLoading, fetchGooglePremiumVoices,
    voMinutes, fetchVoMinutes,
    applyVoiceToReel,
    handlePreviewVoice, playingPreviewId, previewLoadingId,
    isVoiceoverGenerating, narratedSceneIndexes,
  } = useVoiceoverEngine({ scenes, setScenes, speed, voiceoverVolume, onSave, generatingVoiceoverScenes, setGeneratingVoiceoverScenes });

  useEffect(() => { fetchVoMinutes(); }, []);

  // Fetch Google Standard/WaveNet voices whenever language changes (used in Standard tier)
  useEffect(() => { fetchGoogleVoices(googleLanguage); }, [googleLanguage]);

  // Fetch premium voices (ElevenLabs + Google Chirp3-HD) when on premium tier
  useEffect(() => {
    if (voiceTier === "premium") {
      fetchPremiumVoices();
      fetchGooglePremiumVoices(googleLanguage);
    }
  }, [voiceTier]);

  // Refetch Google Chirp3-HD when language changes while on premium tier
  useEffect(() => {
    if (voiceTier === "premium") fetchGooglePremiumVoices(googleLanguage);
  }, [googleLanguage, voiceTier]);

  // Reset sub-filters when tier changes
  useEffect(() => {
    setFilterGender("all");
    setFilterAccent("all");
    setFilterLanguage("all");
    setFilterSearch("");
  }, [voiceTier]);

  useEffect(() => {
    if (selectedSceneIndex >= safeScenes.length) setSelectedSceneIndex(0);
  }, [safeScenes.length]);

  // Shows the ⚙ button once the filter block has scrolled out of view.
  // Previously this collapsed the ~250px filter block itself past
  // scrollTop 40 and re-expanded it below 10. Collapsing made the scroll area
  // taller, which clamped scrollTop back under 10 whenever the list was only
  // a little taller than the panel (e.g. the Favourites filter), re-expanding
  // the header: the panel snapped back to the top on every scroll and the
  // Apply buttons were unreachable.
  useEffect(() => {
    const el = scrollContentRef.current;
    if (!el) return;
    const onScroll = () => {
      const filtersHeight = filtersRef.current?.offsetHeight || 0;
      setFiltersScrolledAway(el.scrollTop > Math.max(filtersHeight - 10, 40));
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // Standard catalog = OpenAI voices + Google Standard/WaveNet for selected language
  // Premium catalog = ElevenLabs voices + Google Chirp3-HD for selected language
  const fullCatalog = useMemo(() => {
    if (voiceTier === "premium") return [...premiumVoices, ...googlePremiumVoices];
    return [...STANDARD_VOICES, ...googleVoices];
  }, [voiceTier, premiumVoices, googlePremiumVoices, googleVoices]);

  const availableGenders = useMemo(() =>
    Array.from(new Set(fullCatalog.map(v => String(v.gender || "").toLowerCase()).filter(Boolean))).sort(),
    [fullCatalog]
  );
  const availableAccents = useMemo(() =>
    Array.from(new Set(fullCatalog.map(v => String(v.accent || "")).filter(Boolean))).sort(),
    [fullCatalog]
  );
  const availableLanguages = useMemo(() =>
    Array.from(new Set(fullCatalog.map(v => String(v.language || "")).filter(Boolean))).sort(),
    [fullCatalog]
  );

  const filteredVoices = useMemo(() => {
    return fullCatalog.filter(voice => {
      if (filterGender !== "all" && String(voice.gender || "").toLowerCase() !== filterGender) return false;
      if (filterAccent !== "all" && String(voice.accent || "") !== filterAccent) return false;
      if (filterLanguage !== "all" && String(voice.language || "") !== filterLanguage) return false;
      if (showFavOnly && !favorites.has(`${voiceProvider(voice)}:${voice.id}`)) return false;
      const q = filterSearch.trim().toLowerCase();
      if (q) {
        const hay = `${voice.name} ${voice.gender || ""} ${voice.accent || ""} ${voice.language || ""} ${voice.category || ""} ${voice.tier || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [fullCatalog, filterGender, filterAccent, filterLanguage, filterSearch, showFavOnly, favorites, voiceTier]);

  // If selected voice gets filtered out, reset to first visible
  useEffect(() => {
    if (filteredVoices.length && !filteredVoices.some(v => v.id === selectedVoiceId)) {
      setSelectedVoiceId(filteredVoices[0].id);
    }
  }, [filteredVoices, selectedVoiceId]);

  // Ambassadors: "Free for you" or the voice's normal price.
  const voiceFreeForAmbassador = (voice) => isVoiceFreeForAmbassador(voiceProvider(voice), voice.id, ambassador);
  const voiceCostsCredits = (voice) => isPremiumVoice(voiceProvider(voice), voice.id);

  const selectedScene = safeScenes[selectedSceneIndex] || null;
  const isGeneratingSelected = !!generatingVoiceoverScenes?.has(selectedSceneIndex);
  const selectedVoice = fullCatalog.find(v => v.id === selectedVoiceId) || null;
  // Price shown before Apply when the selected voice costs credits for this
  // account (an ambassador's free voice doesn't, unless their minutes have
  // run out -- the server then charges this same normal price).
  const selectedVoicePaid = !!selectedVoice && voiceCostsCredits(selectedVoice) && !voiceFreeForAmbassador(selectedVoice);
  const narrationChars = (scene) => normalizeNarrationText(scene?.narration || "").length;

  // Proactive "your selection won't apply here" note (Option 1, 2026-08-12)
  // -- computed BEFORE the user clicks Apply, from the same characters data
  // routes/tts.mjs's generate-batch will resolve turns against server-side.
  // See isSceneFullyCharacterVoiced's own comment for exactly what "fully
  // character-voiced" means (explicit "@Name:" turns plus the
  // single-character rule).
  const selectedSceneFullyTagged = !!selectedScene && isSceneFullyCharacterVoiced(selectedScene, characters);
  const fullyTaggedNarratedCount = useMemo(() =>
    safeScenes.filter((s) => isSceneFullyCharacterVoiced(s, characters)).length,
    [safeScenes, characters]
  );

  // Ambassadors: refresh the minutes shown after any apply, Premium tab too
  // (Chirp for Pro comes out of the same pool).
  const afterApply = () => { if (ambassador) refreshAmbassador(); };

  const handleApplyToScene = async () => {
    if (!selectedScene || !normalizeNarrationText(selectedScene?.narration || "")) return;
    await applyVoiceToReel(selectedVoiceId, voiceTier, [selectedSceneIndex]);
    afterApply();
  };

  const handleApplyToAll = async () => {
    await applyVoiceToReel(selectedVoiceId, voiceTier);
    afterApply();
  };

  const activeFilters = [filterGender, filterAccent, filterLanguage].filter(f => f !== "all").length
    + (filterSearch.trim() ? 1 : 0);

  const clearFilters = () => {
    setFilterGender("all");
    setFilterAccent("all");
    setFilterLanguage("all");
    setFilterSearch("");
  };

  const isLoadingVoices = googleVoicesLoading || (voiceTier === "premium" && (premiumVoicesLoading || googlePremiumVoicesLoading));

  return (
    <div className="panelStickyShell" style={{ maxWidth: "100%", boxSizing: "border-box", overflowX: "hidden" }}>
      <div className="panelStickyTop" style={{ transition: "padding 0.15s" }}>

        {/* Tier toggle — always visible */}
        <div style={{ display: "flex", gap: 6, marginBottom: 10, alignItems: "center" }}>
          {[
            { key: "standard", label: "Standard" },
            ...(premiumAllowed ? [{ key: "premium", label: "Premium" }] : []),
          ].map(({ key, label }) => (
            <button key={key} type="button" onClick={() => setVoiceTier(key)}
              style={{ flex: 1, padding: "6px 0", borderRadius: 6, fontSize: 11, fontWeight: 600, cursor: "pointer",
                background: voiceTier === key ? "var(--chip-bg-strong)" : "var(--onyx-surface)",
                border: `1px solid ${voiceTier === key ? "var(--onyx-cyan)" : "var(--onyx-hairline-strong)"}`,
                color: voiceTier === key ? "var(--onyx-cyan)" : "var(--onyx-text-dim)",
              }}>
              {label}
            </button>
          ))}
          <button type="button" onClick={() => setShowFavOnly(v => !v)}
            title={showFavOnly ? "Show all voices" : "Show only favourites"}
            style={{ padding: "6px 8px", borderRadius: 6, fontSize: 11, fontWeight: 600, cursor: "pointer", flexShrink: 0,
              background: showFavOnly ? "rgba(77,208,255,0.12)" : "var(--onyx-surface)",
              border: `1px solid ${showFavOnly ? "var(--onyx-cyan)" : "var(--onyx-hairline-strong)"}`,
              color: showFavOnly ? "var(--onyx-cyan)" : "var(--onyx-text-dim)",
            }}>
            ★ Favourites
          </button>
          <HelpTooltip topic="voiceover" />
          {/* Back to the filters once they've scrolled away. Always laid out
              (hidden with visibility, not unmounted) so it never changes the
              header's size mid-scroll. */}
          <button type="button" onClick={() => scrollContentRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
            title="Show filters"
            aria-hidden={!filtersScrolledAway}
            tabIndex={filtersScrolledAway ? 0 : -1}
            style={{ visibility: filtersScrolledAway ? "visible" : "hidden", width: 26, height: 26, flexShrink: 0, borderRadius: 6, border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-surface)", color: activeFilters > 0 ? "var(--onyx-cyan)" : "var(--onyx-text-dim)", cursor: "pointer", fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
            {activeFilters > 0 ? `⚙${activeFilters}` : "⚙"}
          </button>
        </div>

        {/* Narration volume + mute — pinned here (not in the scrolling
            filter block) since it's a control you want to reach for at any
            scroll position, not a one-time filter setting. */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            onClick={() => setVoiceoverVolume(voiceoverVolume > 0 ? 0 : lastVoiceoverVolumeRef.current)}
            title={voiceoverVolume > 0 ? "Mute narration" : "Unmute narration"}
            style={{
              width: 26, height: 26, flexShrink: 0, borderRadius: 6, cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13,
              background: voiceoverVolume > 0 ? "var(--onyx-surface)" : "var(--onyx-amber-soft)",
              border: `1px solid ${voiceoverVolume > 0 ? "var(--onyx-hairline-strong)" : "var(--onyx-amber)"}`,
              color: voiceoverVolume > 0 ? "var(--onyx-text-dim)" : "var(--onyx-amber)",
            }}
          >
            {voiceoverVolume > 0 ? "🔊" : "🔇"}
          </button>
          <input
            type="range" min="0" max="100" step="1"
            value={voiceoverVolume ?? 100}
            onChange={e => setVoiceoverVolume(Number(e.target.value))}
            style={{ flex: 1 }}
          />
          <span style={{ fontSize: 11, color: "var(--onyx-text-dim)", fontVariantNumeric: "tabular-nums", width: 34, textAlign: "right", flexShrink: 0 }}>
            {voiceoverVolume ?? 100}%
          </span>
        </div>

      </div>

      {/* Layout: only the tier row and narration volume are pinned at the
          top, and the Apply buttons are pinned in the footer. The filters
          scroll away with the voice list instead of collapsing, so nothing
          changes height while scrolling (see the filtersScrolledAway effect). */}
      <div className="panelStickyContent" ref={scrollContentRef}>
        <div ref={filtersRef} style={{ paddingTop: 8 }}>
            {/* Language selector — applies to Google voices in both tiers */}
            <div style={{ marginBottom: 10 }}>
              <label style={LABEL_STYLE}>
                Language
                <select value={googleLanguage} onChange={e => setGoogleLanguage(e.target.value)} style={SELECT_STYLE}>
                  {GOOGLE_LANGUAGES.map(l => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                  ))}
                </select>
              </label>
            </div>

            {/* Multilingual note */}
            <div style={{ fontSize: 10, color: "var(--onyx-text-faint)", marginBottom: 8, lineHeight: 1.4 }}>
              {voiceTier === "standard"
                ? "Multilingual voices speak any language. Select a language above for additional regional voices."
                : "Premium voices speak 29+ languages automatically. Select a language above for Premium HD regional voices."}
            </div>

            {/* Speed */}
            <div style={{ marginBottom: 10, flexShrink: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <span style={{ fontSize: 11, color: "var(--onyx-text-dim)" }}>Speed</span>
                <span style={{ fontSize: 11, color: "var(--onyx-text-dim)", fontVariantNumeric: "tabular-nums" }}>{speed.toFixed(1)}×</span>
              </div>
              <input type="range" min="0.5" max="2" step="0.1"
                value={speed}
                onChange={e => setSpeed(Number(e.target.value))}
                style={{ width: "100%" }}
              />
            </div>

            {/* Filters */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 6 }}>
              <label style={LABEL_STYLE}>
                Gender
                <select value={filterGender} onChange={e => setFilterGender(e.target.value)} style={SELECT_STYLE}>
                  <option value="all">All</option>
                  {availableGenders.map(g => <option key={g} value={g}>{g.charAt(0).toUpperCase() + g.slice(1)}</option>)}
                </select>
              </label>
              <label style={LABEL_STYLE}>
                Accent
                <select value={filterAccent} onChange={e => setFilterAccent(e.target.value)} style={SELECT_STYLE}>
                  <option value="all">All</option>
                  {availableAccents.map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </label>
              {availableLanguages.length > 1 && (
                <label style={LABEL_STYLE}>
                  Language
                  <select value={filterLanguage} onChange={e => setFilterLanguage(e.target.value)} style={SELECT_STYLE}>
                    <option value="all">All</option>
                    {availableLanguages.map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
              )}
            </div>
            <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
              <input
                value={filterSearch}
                onChange={e => setFilterSearch(e.target.value)}
                placeholder="Search voices…"
                style={{ flex: 1, background: "var(--onyx-bg-2)", border: "1px solid var(--onyx-hairline-strong)", color: "var(--onyx-text)", borderRadius: 4, padding: "6px 8px", fontSize: 11, outline: "none" }}
              />
              {activeFilters > 0 && (
                <button type="button" onClick={clearFilters}
                  style={{ fontSize: 10, padding: "5px 8px", borderRadius: 4, background: "rgba(255,255,255,0.06)", border: "1px solid var(--onyx-hairline-strong)", color: "var(--onyx-text-dim)", cursor: "pointer", flexShrink: 0, whiteSpace: "nowrap" }}>
                  Clear ({activeFilters})
                </button>
              )}
            </div>

            {ambUsage && (
              <div style={{ fontSize: 10, color: "var(--onyx-text-faint)", marginBottom: 6 }}>
                Free voiceover minutes: {ambUsage.voUsed} / {ambUsage.voQuota} this month ({ambUsage.tierLabel === "Pro" ? "Standard and Chirp HD voices" : "Standard voices"})
              </div>
            )}
            {!ambUsage && voMinutes && voiceTier !== "premium" && (
              <div style={{ fontSize: 10, color: "var(--onyx-text-faint)", marginBottom: 6 }}>
                {/* minutes_limit is Infinity server-side (unlimited on free tier),
                    which JSON serializes to null over the wire -- show "Unlimited"
                    rather than the confusing "?" a bare ?? fallback used to show. */}
                VO minutes: {voMinutes.minutes_used ?? 0} / {Number.isFinite(voMinutes.minutes_limit) ? voMinutes.minutes_limit : "Unlimited"}
              </div>
            )}

            {isLoadingVoices && <div style={{ fontSize: 11, color: "var(--onyx-text-dim)", marginBottom: 6 }}>Loading voices…</div>}
            {premiumVoicesError && <div style={{ fontSize: 11, color: "#f87171", marginBottom: 6 }}>{premiumVoicesError}</div>}
            {googleVoicesError && <div style={{ fontSize: 11, color: "#f87171", marginBottom: 6 }}>{googleVoicesError}</div>}
        </div>

        {/* Voice card list */}
        <div style={{ display: "grid", gap: 6, marginBottom: 12 }}>
          {filteredVoices.map(voice => {
            const isSelected = voice.id === selectedVoiceId;
            const isPlaying = playingPreviewId === voice.id;
            const isLoadingPreview = previewLoadingId === voice.id;
            const starred = favorites.has(`${voiceProvider(voice)}:${voice.id}`);
            const isPopular = voiceTier === "premium" && POPULAR_VOICE_NAMES.has(String(voice.name || "").split(" - ")[0].trim());
            const freeForYou = voiceFreeForAmbassador(voice);
            const paid = !!ambassador && !freeForYou && voiceCostsCredits(voice);
            return (
              <div
                key={voice.id}
                onClick={() => setSelectedVoiceId(voice.id)}
                style={{
                  border: `1px solid ${isSelected ? "var(--onyx-cyan)" : "var(--onyx-hairline)"}`,
                  borderRadius: 8,
                  padding: "8px 10px",
                  background: isSelected ? "var(--chip-bg-strong)" : "var(--onyx-surface)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  cursor: "pointer",
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 600, fontSize: 12, color: "var(--onyx-text)" }}>{voice.name}</span>
                    {/* Show Google tier quality badge (Wavenet, Chirp3-HD, etc) but no provider label */}
                    {voice.tier && voice.provider === "google" && (
                      <span style={GOOGLE_TIER_BADGE[voice.tier] || GOOGLE_TIER_BADGE["Standard"]}>
                        {TIER_DISPLAY_LABEL[voice.tier] || voice.tier}
                      </span>
                    )}
                    {freeForYou && (
                      <span style={{ ...BADGE_BASE, color: "var(--onyx-success, #4ade80)", border: "1px solid var(--onyx-success, #4ade80)" }}>
                        {FREE_FOR_YOU}
                      </span>
                    )}
                    {paid && (
                      <span style={{ ...BADGE_BASE, color: "var(--onyx-text-dim)", border: "1px solid var(--onyx-hairline-strong)" }}>
                        1.5 cr / 100 chars
                      </span>
                    )}
                    {isPopular && (
                      <span style={{ ...BADGE_BASE, color: "var(--onyx-cyan)", border: "1px solid var(--onyx-cyan)" }}>
                        Popular
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 10, color: "var(--onyx-text-faint)", marginTop: 2 }}>
                    {[voice.gender, voice.accent !== voice.language ? voice.accent : null].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={e => toggleFavorite(e, voice)}
                  title={starred ? "Remove from favourites" : "Add to favourites"}
                  style={{
                    width: 22, height: 22, flexShrink: 0, border: "none", background: "transparent",
                    color: starred ? "var(--onyx-cyan)" : "var(--onyx-text-faint)",
                    cursor: "pointer", fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", padding: 0,
                  }}
                >
                  {starred ? "★" : "☆"}
                </button>
                <button
                  type="button"
                  onClick={e => { e.stopPropagation(); handlePreviewVoice(voice, voiceTier); }}
                  disabled={isLoadingPreview}
                  title="Preview voice"
                  style={{
                    width: 26, height: 26, flexShrink: 0, borderRadius: 5, fontSize: 11,
                    background: isPlaying ? "var(--onyx-cyan)" : "var(--chip-bg)",
                    border: isPlaying ? "1px solid var(--onyx-cyan)" : "1px solid var(--onyx-hairline-strong)",
                    color: isPlaying ? "var(--onyx-bg-2)" : "var(--onyx-text)",
                    cursor: isLoadingPreview ? "wait" : "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                >
                  {isLoadingPreview ? "…" : isPlaying ? "■" : "▶"}
                </button>
              </div>
            );
          })}
          {!filteredVoices.length && !isLoadingVoices && (
            <div style={{ fontSize: 12, color: "var(--onyx-text-dim)", padding: "8px 0" }}>No voices match filters.</div>
          )}
        </div>

        {/* Selected voice summary */}
        {selectedVoice && (
          <div style={{ marginBottom: 12, padding: "7px 10px", borderRadius: 7, background: "var(--chip-bg-strong)", border: "1px solid var(--onyx-cyan)", fontSize: 11, color: "var(--onyx-text)" }}>
            Selected: <strong style={{ color: "var(--onyx-text)" }}>{selectedVoice.name}</strong>
          </div>
        )}

        {/* Scene list */}
        <div style={{ fontSize: 11, color: "var(--onyx-text-dim)", marginBottom: 6, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>
          Scenes
        </div>
        <div style={{ display: "grid", gap: 6, marginBottom: 12 }}>
          {safeScenes.map((scene, index) => {
            const narration = normalizeNarrationText(scene?.narration || "");
            const isSelected = index === selectedSceneIndex;
            const isGenerating = !!generatingVoiceoverScenes?.has(index);
            const characterVoiceNames = narration ? sceneCharacterVoiceNames(scene, characters) : [];
            return (
              <button
                key={scene?.id ?? index}
                type="button"
                onClick={() => setSelectedSceneIndex(index)}
                style={{
                  textAlign: "left",
                  width: "100%",
                  minWidth: 0,
                  boxSizing: "border-box",
                  border: `0.5px solid ${isSelected ? "var(--onyx-cyan)" : "var(--onyx-hairline)"}`,
                  borderRadius: 8,
                  padding: "8px 10px",
                  background: isSelected ? "var(--chip-bg-strong)" : "var(--onyx-surface)",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                {/* Status wraps rather than being clipped: long voice names
                    (ElevenLabs names can be a full sentence) used to push past
                    the row's right edge, where the panel's overflow-x: hidden
                    cut them off. */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 11, color: "var(--onyx-text)", flexShrink: 0 }}>Scene {index + 1}</div>
                  <span style={{ ...statusStyle, color: isGenerating ? "var(--onyx-cyan,#4dd0ff)" : "var(--onyx-text-faint)" }}>
                    {isGenerating
                      ? "⏳ generating…"
                      // Saved with an OpenAI voice: show the Google voice that
                      // voice now maps to on the server (OpenAI voices are retired).
                      // Regenerate still uses the voice picked below, as on main.
                      : savedOpenAiVoiceLabel(scene)
                      ? `🎙 ${savedOpenAiVoiceLabel(scene)}`
                      : scene?.voiceoverVoiceName
                      ? `🎙 ${scene.voiceoverVoiceName}`
                      : scene?.voiceoverUrl
                      ? "🎙 voice assigned"
                      : "No voice"}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: "var(--onyx-text-dim)", overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
                  {narration || <span style={{ opacity: 0.4 }}>No narration</span>}
                </div>
                {characterVoiceNames.length > 0 && (
                  <div style={{ fontSize: 10, lineHeight: 1.35, color: "var(--onyx-cyan,#4dd0ff)", overflowWrap: "anywhere" }}>
                    Using {characterVoiceNames.map((name) => `${name}'s`).join(" and ")} voice{characterVoiceNames.length > 1 ? "s" : ""}
                  </div>
                )}
                {/* Lip-synced (Lip-sync button or Talking presenter): the
                    voice is baked into the video, so the voiceover isn't
                    played separately (utils/lipSyncState.js). */}
                {voiceIsInVideo(scene) && (
                  <div style={{ fontSize: 10, lineHeight: 1.35, color: "var(--onyx-text-faint)" }}>
                    🎬 Voice is in the video
                  </div>
                )}
              </button>
            );
          })}
          {!safeScenes.length && (
            <div style={{ fontSize: 12, color: "var(--onyx-text-dim)" }}>No scenes in this reel.</div>
          )}
          {/* Report the selected scene's AI voiceover (Google Play AI-content
              policy). Outside the row: each row is itself a <button>. Only
              generated speech (tts/tts_*.mp3), never a user's own audio
              dropped on the voice track. */}
          {selectedScene && isGeneratedVoiceoverUrl(selectedScene.voiceoverUrl || selectedScene.voiceover) && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 2, fontSize: 11, color: "var(--onyx-text-faint)" }}>
              <span>Scene {selectedSceneIndex + 1} voiceover</span>
              <ReportOutputButton
                itemId={`voiceover:${selectedScene.id}`}
                kind="voiceover"
                url={selectedScene.voiceoverUrl || selectedScene.voiceover}
                className=""
                style={{ padding: "4px 10px", minHeight: 28, fontSize: 11 }}
              />
            </div>
          )}
        </div>

      </div>

      {/* Sticky footer: always visible below the scroll area. */}
      <div className="panelStickyFooter">
        {/* Fully-tagged notes (Option 1, 2026-08-12): shown BEFORE the user
            clicks Apply, not just after -- a scene whose every speaker turn
            resolves to its own tagged character's linked voice ignores
            whatever's selected above entirely (see routes/tts.mjs's
            generate-batch: tagged-with-linked-voice always wins over the
            manual pick), so silently letting the button imply "this voice"
            would read as a bug once the user noticed nothing changed. */}
        {selectedSceneFullyTagged && (
          <div style={{ fontSize: 10, color: "var(--onyx-amber)", marginBottom: 6, lineHeight: 1.4 }}>
            This scene is fully voiced by its tagged characters — Apply to scene will use each character's own voice; your selection has no effect here.
          </div>
        )}
        {!selectedSceneFullyTagged && fullyTaggedNarratedCount > 0 && (
          <div style={{ fontSize: 10, color: "var(--onyx-text-faint)", marginBottom: 6, lineHeight: 1.4 }}>
            {fullyTaggedNarratedCount} scene{fullyTaggedNarratedCount > 1 ? "s are" : " is"} fully voiced by tagged characters and won't use your selection if applied to all.
          </div>
        )}

        {voiceIsInVideo(selectedScene) && (
          <div style={{ fontSize: 10, color: "var(--onyx-amber)", marginBottom: 6, lineHeight: 1.4 }}>
            This scene's voice is in its lip-synced video. Applying a new voiceover mutes the video's own audio until you regenerate to re-sync.
          </div>
        )}

        {/* Price before Apply, for a voice that costs credits */}
        {selectedVoicePaid && (
          <div style={{ fontSize: 11, color: "var(--onyx-text-dim)", marginBottom: 6 }}>
            {selectedVoice.name} costs 1.5 credits per 100 characters
            {selectedScene && narrationChars(selectedScene) > 0 && ` · this scene ≈ ${premiumVoiceCredits(narrationChars(selectedScene))} credits`}
            {narratedSceneIndexes.length > 1 && ` · all scenes ≈ ${premiumVoiceCredits(narratedSceneIndexes.reduce((n, i) => n + narrationChars(safeScenes[i]), 0))} credits`}
          </div>
        )}

        {/* Apply buttons */}
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            onClick={handleApplyToScene}
            disabled={!selectedScene || !normalizeNarrationText(selectedScene?.narration || "") || loading || isGeneratingSelected || !selectedVoice}
            style={{ flex: 1, padding: "9px 10px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: "var(--btn-primary-grad)", border: "none", color: "var(--btn-primary-text)", cursor: (loading || isGeneratingSelected) ? "not-allowed" : "pointer" }}
          >
            {isGeneratingSelected ? "Applying…" : "Apply to scene"}
          </button>
          <button
            type="button"
            onClick={handleApplyToAll}
            disabled={!narratedSceneIndexes.length || loading || isVoiceoverGenerating || !selectedVoice}
            style={{ flex: 1, padding: "9px 10px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: "var(--chip-bg,rgba(255,255,255,0.06))", border: "0.5px solid var(--onyx-hairline-strong)", color: "var(--onyx-text)", cursor: (loading || isVoiceoverGenerating) ? "not-allowed" : "pointer" }}
          >
            {isVoiceoverGenerating ? "Applying…" : "Apply to all"}
          </button>
        </div>
      </div>

      {status && (
        <div style={{ padding: "8px 14px", fontSize: 12, color: "var(--onyx-success)", background: "var(--onyx-surface-2)", borderTop: "1px solid var(--onyx-hairline)", textAlign: "center" }}>
          {status}
        </div>
      )}
    </div>
  );
}
