import React, { useState, useEffect, useRef } from "react";
import HelpTooltip from "./HelpTooltip.jsx";
import CharacterTagTextarea from "./CharacterTagTextarea.jsx";
import PromptHelper from "./PromptHelper.jsx";
import { getAuthHeaders } from "../utils/auth.js";
import { TALKING_PRESENTER, DEFAULT_PRESENTER_RESOLUTION, presenterSceneBody } from "../utils/talkingPresenter.js";
import useAmbassador from "../hooks/useAmbassador.js";
import { ambassadorFeatures, isFreeVideoModel, FREE_FOR_YOU } from "../utils/ambassador.js";
import ReportOutputButton from "./ReportOutputButton.jsx";
import { canRedo, markEditedStickClip } from "../utils/redoScene.js";
import { confirmStickReplace, isStickScene, creditLine } from "../utils/stickReplace.js";
import { sceneMediaIsAiGenerated } from "../utils/reportOutput.js";
import { useVideoModels, LONG_SCENE_SECONDS } from "../utils/videoModels.js";
import { DEFAULT_VIDEO_MODEL } from "../utils/defaultVideoModel.js";
import AddLogoModal from "./AddLogoModal.jsx";
import FrameShapeNotice from "./FrameShapeNotice.jsx";
import { endFrameNeedsStart } from "../utils/frameImages.js";
import { isStillGenerating } from "../utils/videoJobs.js";
import { sceneResolution } from "../utils/videoResolution.js";
import HookPicker from "./HookPicker.jsx";
import { narrationOpeningRequest, applyNarrationHook } from "../utils/copyWriter.js";
import { effectiveSceneDuration } from "../utils/sceneDuration.js";
import ScenePrice from "./ScenePrice.jsx";
import SceneStill from "./SceneStill.jsx";
import { isTemplateCard } from "../utils/templateCard.js";
import { isToonScene } from "../utils/toonReel.js";
import { sceneEstimateBody, estimateFor, UNPRICED_TEXT } from "../utils/scenePrice.js";

function normalizeNarrationText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

// Mirrors normalize() in backend/lib/resolveCharacterTags.js so the chip's
// resolved/unresolved state matches what the server will actually resolve.
function normalizeTagName(value) {
  return String(value || "").toLowerCase().replace(/\s+/g, "");
}

// Character names currently tagged in a scene's prompt text (for the chip row).
function parseTaggedNames(text) {
  const matches = [...String(text || "").matchAll(/@([A-Za-z0-9_]+)/g)];
  return [...new Set(matches.map((m) => m[1]))];
}

// Narration-specific: mirrors backend/lib/resolveTaggedEntities.js's
// LEADING_SPEAKER_TAG_RE exactly (leading "@Tag: " only, not any @Tag
// anywhere in the text). Deliberately NOT parseTaggedNames above -- that
// one matches an @Tag anywhere in the string, which is correct for action
// (every match there really does resolve into elements[]), but narration's
// voice lookup only ever honors a leading tag. Using parseTaggedNames for
// narration's chip row would show a chip for a mid-sentence @Tag that the
// backend silently ignores for voice purposes -- a real UI/backend mismatch,
// not just a style choice.
function parseLeadingSpeakerTag(text) {
  const match = String(text || "").match(/^@([A-Za-z0-9_]+):/);
  return match ? [match[1]] : [];
}

// Generation models come from GET /api/kling/models (useVideoModels) --
// the backend registry decides what's offered and the real credit ranges.
// Talking presenter is a separate pipeline (routes/presenter.js), so its
// option stays here: 480p 5s + standard start frame (34 + 6) up to 768p 15s
// + high-quality start frame (160 + 16).
const TALKING_PRESENTER_OPTION = { id: TALKING_PRESENTER, label: "🎙 Talking presenter", credits: 176, creditsLabel: "40-176 cr/scene" };

function buildRegenOptions(models, currentId) {
  const opts = models.map(m => ({
    id: m.id,
    label: m.premium ? `✨ ${m.label}` : m.label,
    credits: m.credits,
    creditsLabel: (m.creditsLabel || "").replace(" credits/scene", " cr/scene"),
    premium: !!m.premium,
  }));
  // A scene/editor still set to a model that's since been hidden from the
  // pickers keeps working (the backend still accepts it) -- show it rather
  // than letting the <select> silently display a different model.
  if (models.length && currentId && currentId !== TALKING_PRESENTER && !opts.some(o => o.id === currentId)) {
    opts.push({ id: currentId, label: `${currentId} (retired)`, credits: 0, creditsLabel: "being phased out" });
  }
  return [...opts, TALKING_PRESENTER_OPTION];
}

// Why a scene can't be lip-synced right now, or null when it can. Mirrors
// the backend's checks in routes/lipsync.js so the button explains itself
// instead of failing after a round trip.
function lipSyncBlocker(sc, isGenerating) {
  if (sc.lipSynced) return "Already lip-synced to this voiceover";
  if (isGenerating || sc.generationPending) return "Wait for this scene to finish generating";
  if (sc.mediaType !== "video" || !(sc.mediaUrl || sc.url)) return "Generate or add a video for this scene first";
  if (!sc.voiceoverUrl) return "Add a voiceover to this scene first";
  if (sc.voiceoverStale) return "The narration changed since the voiceover was made -- regenerate the voiceover first";
  if ((sc.voiceoverSegments?.length || 0) > 1) return "Lip-sync needs a single-speaker voiceover";
  return null;
}

// Client-side estimate only (the backend charges on the video's real,
// probed length). Same formula as syncSurchargeCredits in the backend's
// lib/syncLipSync.js: $0.128/s x 1.33 markup, 1 credit = $0.01.
function lipSyncCreditEstimate(sc) {
  const seconds = Number(sc.sourceDuration || sc.duration) || 5;
  return Math.ceil((seconds * 0.128 * 1.33) / 0.01);
}

// The previous scene's generated video, if it has one -- what "Continue
// from previous scene" starts from (EditorV2's regenerateScene sends it as
// continue_from_video_url).
export function previousSceneVideoUrl(scenes, index) {
  const prev = index > 0 ? scenes[index - 1] : null;
  if (!prev || prev.mediaType !== "video") return null;
  return prev.mediaUrl || prev.url || null;
}

export default function StoryboardPanel({
  brandId,
  scenes,
  activeScene,
  setActiveScene,
  updateScenes,
  onSaveScene,
  onDeleteScene,
  onGenerateScene,
  onRedoScene,
  onRedoToon,
  onUseLateResult,
  generatingScenes = {},
  onAddScene,
  regenModel = DEFAULT_VIDEO_MODEL,
  onRegenModelChange,
  supportsRefs = false,
  supportsEndFrame = false,
  supportsStartImage = false,
  supportsAddLogo = false,
  imageLimits = null,
  logoModels = "",
  durationSpec = null,
  supports1080pUpgrade = false,
  resolutionOptions = null,
  aspectRatio = "9:16",
  onUpscaleScene,
  upscalingScenes = {},
  onLipSyncScene,
  lipSyncingScenes = {},
  upscaleCapabilities = {},
  onReorder,
  timelineState,
  dispatch,
}) {
  // Scene drag-to-reorder — was completely unwired until 2026-08-17 (found
  // during the tool tutorial campaign: a real moveScene(from,to) function
  // existed in EditorV2.jsx but nothing ever called it, no drag handlers
  // existed here at all). Uses a small dedicated drag handle rather than
  // making the whole card draggable, so it doesn't fight with the card's
  // own click-to-select and its many nested buttons/inputs.
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);

  // Selecting a scene card here only ever updated `activeScene` -- the
  // matching timeline clip never got the SequencerPanel's own `selected`
  // highlight, since that's driven by a separate SELECT dispatch (only ever
  // fired from a timeline click, see SequencerPanel.jsx's TrackRowBase).
  // The reverse direction (timeline click -> scene highlight) already
  // worked. Confirmed via a real UX audit (2026-08-27) as a genuine gap,
  // not a data-model problem -- clip.sceneId already links every clip back
  // to its scene (SPLIT_CLIP and SPEED_RAMP_PRESET both preserve it), this
  // was purely missing UI wiring. A split scene can have multiple clips;
  // picks the earliest by startTime as the representative one to select.
  const sceneCardRefs = useRef({});
  function handleSceneClick(sceneId) {
    setActiveScene(sceneId);
    if (!dispatch || !timelineState) return;
    const matches = timelineState.tracks
      .flatMap(t => t.clips)
      .filter(c => c.sceneId === sceneId)
      .sort((a, b) => a.startTime - b.startTime);
    if (matches[0]) dispatch({ type: "SELECT", clipId: matches[0].id });
  }

  // Auto-scroll the active scene's card into view -- e.g. when the
  // playhead crosses into a new scene during playback, or a timeline click
  // sets activeScene to a scene whose card is currently scrolled out of
  // view. Neither direction auto-scrolled before this (audit finding).
  useEffect(() => {
    sceneCardRefs.current[activeScene]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeScene]);
  const [stockQuery, setStockQuery] = useState({});
  const [stockResults, setStockResults] = useState({});
  const [stockSearching, setStockSearching] = useState({});
  const [uploadingScene, setUploadingScene] = useState({});
  // Ambassador accounts (src/utils/ambassador.js): every model is offered;
  // Pro's free ones say so, the rest show their normal credit price.
  const { ambassador } = useAmbassador();
  const ambF = ambassadorFeatures(ambassador);
  const videoModels = useVideoModels();
  const regenOptions = buildRegenOptions(videoModels, regenModel);
  const [uploadingSourceImage, setUploadingSourceImage] = useState({});
  const [characters, setCharacters] = useState([]);
  // Upscale controls are ephemeral per-scene UI state (which of the 5
  // models is selected, and that model's current control value) -- not
  // persisted scene data, so this lives in local component state rather
  // than on the scene object itself. Keyed by scene id so switching the
  // active scene doesn't lose another scene's in-progress picker state.
  const [upscaleOpen, setUpscaleOpen] = useState({});
  const [upscaleModel, setUpscaleModel] = useState({});
  const [upscaleParam, setUpscaleParam] = useState({});

  // Live credit estimate (2026-08-08) -- calls GET /api/models/estimate-cost,
  // which runs the REAL getSceneCost() server-side (see that route's own
  // comment) rather than duplicating any pricing formula in JS. Built for
  // seedance-2.5's non-trivial token-based cost, but the fetch itself is
  // generic to whatever model/duration/resolution/aspectRatio are current
  // for the active scene. Debounced (400ms) so dragging the duration
  // slider doesn't fire a request per pixel of drag.
  // Now POST /api/kling/estimate-scenes (scene start frames build), which
  // also decides whether this scene gets a start frame -- from its text,
  // reference mode, Start Image and "Continue from previous scene" -- using
  // the same functions as the real charge.
  // Talking presenter scenes use POST /api/presenter/estimate instead, which
  // also returns the lip-sync credits and anything blocking the scene.
  const [savedEstimate, setSavedEstimate] = useState({ key: null, value: null }); // value: { videoCredits, startFrameCredits, startFrameApplies, total, startFrameModels } | presenter: { presenter, blocker, startFrameCredits, lipSyncCredits, total, secondsSource, ... }
  // The strip shows every scene; only the selected one's settings are open,
  // and that is the one priced.
  const shownId = scenes.some((s) => s.id === activeScene) ? activeScene : scenes[0]?.id;

  const activeIndex = scenes.findIndex((s) => s.id === shownId);
  const activeSceneObj = activeIndex >= 0 ? scenes[activeIndex] : null;
  const activeDuration = effectiveSceneDuration(activeSceneObj?.duration, durationSpec);
  const activeResolution = sceneResolution(activeSceneObj?.resolution, { resolutionOptions, supports1080pUpgrade });
  const isPresenter = regenModel === TALKING_PRESENTER && !isToonScene(activeSceneObj);
  const estimateKey = !activeSceneObj ? null : JSON.stringify(isPresenter
    ? { url: "/api/presenter/estimate", body: { ...presenterSceneBody(activeSceneObj), brand_id: brandId || null } }
    : { url: "/api/kling/estimate-scenes", body: sceneEstimateBody({
        scene: activeSceneObj, model: regenModel, aspectRatio, brandId, supportsRefs, supportsStartImage, supportsEndFrame,
        resolution: activeResolution,
        continueUrl: activeSceneObj.continueFromPrevious ? previousSceneVideoUrl(scenes, activeIndex) : null,
      }) });
  const { estimate, loading: estimateLoading } = estimateFor(savedEstimate, estimateKey);
  const estimatedCredits = estimate?.total ?? null;
  useEffect(() => {
    if (!estimateKey) return;
    let cancelled = false;
    const save = (value) => { if (!cancelled) setSavedEstimate({ key: estimateKey, value }); };
    const timer = setTimeout(async () => {
      try {
        const { url, body } = JSON.parse(estimateKey);
        const headers = await getAuthHeaders();
        headers["Content-Type"] = "application/json";
        const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
        const data = await res.json().catch(() => null);
        if (url === "/api/presenter/estimate") {
          const usable = res.ok && data && (data.blocker || Number.isFinite(data.total));
          save(usable ? { ...data, presenter: true } : null);
          return;
        }
        const sc = data?.scenes?.[0];
        save(res.ok && sc && sc.videoCredits != null ? { ...sc, startFrameModels: data.startFrameModels || [] } : null);
      } catch {
        save(null);
      }
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [estimateKey]);

  useEffect(() => {
    (async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch("/api/characters", { headers });
        const data = await res.json();
        setCharacters(data.characters || []);
      } catch (e) {
        console.error("[StoryboardPanel] failed to load characters:", e);
      }
    })();
  }, []);

  // Scene 1's "3 hooks" picker: the id of the scene it is open for (null = closed).
  const [hookSceneId, setHookSceneId] = useState(null);

  const updateField = (sceneId, field, value) => {
    const next = scenes.map((sc) => {
      if (String(sc.id) !== String(sceneId)) return sc;

      if (field === "narration") {
        const prevText = normalizeNarrationText(sc.narration || "");
        const nextText = normalizeNarrationText(value);
        if (prevText !== nextText) {
          return markEditedStickClip({ ...sc, narration: value, voiceoverStale: !!nextText });
        }
      }

      return { ...sc, [field]: value };
    });

    updateScenes(next);
  };

  // Asked before any way of replacing a stick man clip (utils/stickReplace.js); other scenes go straight through.
  const mayReplace = (sceneId, what, cost) => confirmStickReplace(scenes.find((sc) => String(sc.id) === String(sceneId)), { what, cost });

  const changeMode = (sceneId, mode) => {
    if (mode === "stock" && !mayReplace(sceneId, "stock footage")) return;
    updateField(sceneId, "mode", mode);
  };

  const handleStockSearch = async (sceneId) => {
    const q = (stockQuery[sceneId] || "").trim();
    if (!q) return;
    setStockSearching((prev) => ({ ...prev, [sceneId]: true }));
    try {
      const res = await fetch(`/api/stock/videos?q=${encodeURIComponent(q)}&per_page=9&orientation=portrait`);
      const data = await res.json();
      setStockResults((prev) => ({ ...prev, [sceneId]: data.videos || [] }));
    } catch (e) {
      console.error("Stock search failed:", e);
    } finally {
      setStockSearching((prev) => ({ ...prev, [sceneId]: false }));
    }
  };

  const handleSelectStock = (sceneId, video) => {
    if (sceneId == null) {
      console.warn("[StoryboardPanel] handleSelectStock called with nullish sceneId — scene is missing an id");
      return;
    }
    if (!mayReplace(sceneId, "a stock video")) return;
    updateScenes(prev => prev.map((sc) =>
      String(sc.id) !== String(sceneId) ? sc : {
        ...sc,
        url: video.url,
        mediaUrl: video.url,
        mediaType: "video",
        stockSource: "stock",
        thumbnail: video.thumb,
      }
    ));
  };

  const handleUpload = async (sceneId, file) => {
    if (!file || !mayReplace(sceneId, "your upload")) return;
    setUploadingScene((prev) => ({ ...prev, [sceneId]: true }));
    try {
      const headers = await getAuthHeaders();
      const form = new FormData();
      form.append("files", file);
      form.append("assetType", file.type.startsWith("video/") ? "video" : "image");
      if (brandId) form.append("brandId", brandId);
      const res = await fetch("/api/media/upload", { method: "POST", headers, body: form });
      const data = await res.json();
      const uploaded = data?.files?.[0];
      if (uploaded) {
        updateScenes(prev => prev.map((sc) =>
          String(sc.id) !== String(sceneId) ? sc : {
            ...sc,
            url: uploaded.url,
            mediaUrl: uploaded.url,
            mediaType: uploaded.type,
            thumbnail: uploaded.thumbnailUrl || "",
            stockSource: "upload",
          }
        ));
      }
    } catch (e) {
      console.error("Upload failed:", e);
    } finally {
      setUploadingScene((prev) => ({ ...prev, [sceneId]: false }));
    }
  };

  const [logoSceneId, setLogoSceneId] = useState(null);

  // Distinct from handleUpload -- writes sourceImageUrl only, never
  // mediaUrl/mediaType/mode, so it can't be clobbered by a generation
  // completion the way the old mediaType==="image" workaround was.
  const handleUploadSourceImage = async (sceneId, file, field = "sourceImageUrl") => {
    if (!file) return;
    const busyKey = `${sceneId}:${field}`;
    setUploadingSourceImage((prev) => ({ ...prev, [busyKey]: true }));
    try {
      const headers = await getAuthHeaders();
      const form = new FormData();
      form.append("files", file);
      form.append("assetType", "image");
      if (brandId) form.append("brandId", brandId);
      const res = await fetch("/api/media/upload", { method: "POST", headers, body: form });
      const data = await res.json();
      const uploaded = data?.files?.[0];
      if (uploaded) {
        updateField(sceneId, field, uploaded.url);
      }
    } catch (e) {
      console.error("Start / end image upload failed:", e);
    } finally {
      setUploadingSourceImage((prev) => ({ ...prev, [busyKey]: false }));
    }
  };

  const applyLate = (sceneId) => {
    if (!mayReplace(sceneId, "the finished video", "You have already paid for it.")) return;
    onUseLateResult?.(sceneId);
  };

  // -> false when cancelled, so the box can be cleared
  const applyDirectUrl = (sceneId, url) => {
    if (!mayReplace(sceneId, "the media at that address")) return false;
    const isVideo = /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url) || /^https:\/\/api\.sync\.so\//i.test(url);
    updateScenes(prev => prev.map(s => s.id === sceneId ? {
      ...s,
      url,
      mediaUrl: url,
      mediaType: isVideo ? "video" : "image",
      stockSource: "direct",
      thumbnail: isVideo ? null : url,
    } : s));
    return true;
  };

  // One question for Generate: the stick man warning with its price, or the long-scene price check.
  const generate = (sc, isPresenter) => {
    // Long scenes (HappyWan to 45s, MAGI-2 to 30s) cost a lot more than the 5s default: confirm the price first.
    const seconds = effectiveSceneDuration(sc.duration, durationSpec);
    const free = isFreeVideoModel(regenModel, ambassador), credits = sc.id === shownId ? estimatedCredits : null;
    if (isStickScene(sc)) {
      if (!confirmStickReplace(sc, { what: "AI video", cost: creditLine(credits, { free }) })) return;
    } else if (!isPresenter && seconds > LONG_SCENE_SECONDS) {
      const cost = free ? "It is free for you." : credits != null ? `Generating it will cost ${credits} credits.` : `Its price ${UNPRICED_TEXT}.`;
      if (!window.confirm(`This scene is ${seconds}s long. ${cost} Generate?`)) return;
    }
    onGenerateScene(sc.id);
  };

  const lipSync = (sc, credits) => {
    if (!mayReplace(sc.id, "a lip-synced video", `It will cost about ${credits} credits.`)) return;
    onLipSyncScene(sc.id);
  };

  const handleClearMedia = (sceneId) => {
    if (!mayReplace(sceneId, "an empty scene")) return;
    updateScenes(prev => prev.map((sc) =>
      String(sc.id) !== String(sceneId) ? sc : { ...sc, url: "", mediaUrl: "", thumbnail: "", stockSource: "" }
    ));
  };

  const modelPicker = onRegenModelChange && ambF.regenerate && (
        <div onClick={e => e.stopPropagation()}>
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--onyx-text-dim)", marginBottom: 5, textTransform: "uppercase", letterSpacing: 1 }}>Generate model</div>
          {/* Native <select>/<option> can't be styled beyond browser
              defaults in any browser -- no gradient/badge/icon is possible
              on an individual <option>. The premium "visual treatment" for
              seedance-2.5 is instead: a distinguishing marker baked into
              the option's own label text (✨, see buildRegenOptions), a
              gold-tinted border/glow on the SELECT ITSELF when it's the
              current selection (a real, CSS-styleable element), and the
              banner block below it. */}
          {(() => {
            const selectedOpt = regenOptions.find(o => o.id === regenModel);
            const isPremium = !!selectedOpt?.premium;
            return (
              <>
                <select
                  value={regenModel}
                  onChange={e => onRegenModelChange(e.target.value)}
                  style={{
                    width: "100%", padding: "6px 10px", borderRadius: 8, fontSize: 12,
                    border: isPremium ? "1px solid rgba(251,191,36,0.6)" : "1px solid var(--st-edge, rgba(255,255,255,0.12))",
                    boxShadow: isPremium ? "0 0 0 1px rgba(251,191,36,0.15)" : "none",
                    background: "var(--onyx-bg)", color: "var(--onyx-text)",
                  }}
                >
                  {regenOptions.map(opt => (
                    <option key={opt.id} value={opt.id} disabled={opt.disabled}>{opt.label}{opt.disabled ? "" : isFreeVideoModel(opt.id, ambassador) ? ` — ${FREE_FOR_YOU}` : ` — ${opt.creditsLabel || `${opt.credits} cr/scene`}`}</option>
                  ))}
                </select>
                {isPremium && (
                  <div style={{
                    marginTop: 6, padding: "5px 8px", borderRadius: 6, fontSize: 10.5,
                    background: "linear-gradient(90deg, rgba(251,191,36,0.15), rgba(251,146,60,0.08))",
                    border: "1px solid rgba(251,191,36,0.3)", color: "#fbbf24",
                    display: "flex", alignItems: "center", gap: 6,
                  }}>
                    <span>⭐</span>
                    <span>Premium model — token-based pricing, cost scales with duration/resolution/aspect ratio</span>
                  </div>
                )}
              </>
            );
          })()}
        </div>
      );

  return (
    <div className="onyx-scenes-root">
      <div className="onyx-scenes">
      <div className="onyx-film" aria-label="Scenes">
        {scenes.map((sc, index) => {
          const still = sc.thumbnail || sc.stockThumb || (sc.mediaType === "image" ? sc.mediaUrl : null);
          return (
            <button key={sc.id} draggable aria-label={`Scene ${index + 1}`} aria-current={sc.id === shownId ? "true" : undefined}
              title="Click to select, drag to reorder"
              className={`onyx-film-item${sc.id === shownId ? " active" : ""}${dragOverIndex === index && dragIndex !== null && dragIndex !== index ? " over" : ""}`}
              ref={el => { sceneCardRefs.current[sc.id] = el; }}
              onClick={() => handleSceneClick(sc.id)}
              onDragStart={e => { setDragIndex(index); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(index)); }}
              onDragEnd={() => { setDragIndex(null); setDragOverIndex(null); }}
              onDragOver={e => { if (dragIndex === null || dragIndex === index) return; e.preventDefault(); if (dragOverIndex !== index) setDragOverIndex(index); }}
              onDrop={e => { e.preventDefault(); if (dragIndex === null || dragIndex === index) return; onReorder?.(dragIndex, index); setDragIndex(null); setDragOverIndex(null); }}>
              {still || sc.mediaUrl || sc.url ? <SceneStill picture={still} video={sc.mediaUrl || sc.url}/>
                : <span className="onyx-film-empty">Empty</span>}
              <b>{index + 1}</b>
            </button>
          );
        })}
        {onAddScene && <button className="onyx-film-add" aria-label="Add scene" onClick={() => onAddScene()}>+</button>}
      </div>
      <div className="onyx-scene-editor">
      {scenes.map((sc, index) => {
        if (sc.id !== shownId) return null;
        const mode = sc.mode || "ai";
        const isStock = mode === "stock";
        const toon = isToonScene(sc);   // no paid options, start or end image, or camera settings
        const card = isTemplateCard(sc) || toon;   // a card or a cartoon clip: nothing here may generate over it

        return (
          <div
            key={sc.id}
            className={"sceneCard" + (sc.id === activeScene ? " active" : "")}
            onClick={() => handleSceneClick(sc.id)}
          >
            {/* ── Header row ── */}
            <div className="sceneHeaderRow">
              <div className="sceneTitle" style={{ whiteSpace: "nowrap", flexShrink: 0, fontSize: 13, fontWeight: 600 }}>
                {sc.name ?? `Scene ${index + 1}`}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 4 }} onClick={(e) => e.stopPropagation()}>
                <select
                  value={mode}
                  onChange={(e) => changeMode(sc.id, e.target.value)}
                >
                  <option value="ai">AI</option>
                  <option value="stock">Stock</option>
                </select>
                {mode === "ai" && <HelpTooltip topic="kling" />}
              </div>

              <button
                className="sceneSmallBtn"
                onClick={(e) => { e.stopPropagation(); onSaveScene(sc.id); }}
              >
                Save
              </button>

              {scenes.length > 1 && (
                <button
                  className="sceneSmallBtn"
                  title="Delete scene"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteScene?.(sc.id);
                  }}
                  style={{ color: "#f87171" }}
                >
                  ✕
                </button>
              )}

              {/* AI-generated media (video, lip-sync, presenter, avatar):
                  report it (Google Play AI-content policy,
                  src/utils/reportOutput.js). */}
              {(sceneMediaIsAiGenerated(sc) || (sc.avatar_status === "completed" && sc.avatar_video_url)) && (
                <ReportOutputButton
                  itemId={`scene:${sc.id}`}
                  kind={sceneMediaIsAiGenerated(sc) ? "scene_video" : "avatar_video"}
                  url={sceneMediaIsAiGenerated(sc) ? (sc.mediaUrl || sc.url) : sc.avatar_video_url}
                />
              )}

            </div>

            {/* ── Duration ── */}
            {/* Renders from the selected model's real duration spec (see
                GET /api/models/capabilities, backed by VIDEO_MODELS' own
                duration field in kling.js) instead of one hardcoded
                [3,5,8,10] set applied identically to every model -- each
                model's real provider-side range differs (Kling/Wan: {5,10},
                Veo: {4,6,8}, Seedance 1 Pro: 2-12, Seedance 2.0: 4-15, both
                Vidu models: 1-16). Falls back to Kling's own spec (the
                app's default model) during the brief window before
                capabilities have loaded, rather than rendering nothing. */}
            {toon ? null : isPresenter ? (   // a cartoon clip is as long as its lines; 5s or 10s would cut or pad it
              <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 8 }} onClick={(e) => e.stopPropagation()}>
                Length: follows the voiceover (5–15 seconds)
              </div>
            ) : (() => {
              const spec = durationSpec || { type: "discrete", values: [5, 10], default: 5 };
              return (
                <div
                  style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <span style={{ fontSize: 12, opacity: 0.7, marginRight: 2 }}>Duration:</span>
                  {sc.hookCard ? (   // a rendered card: its own length, not one of the video model's
                    <>
                      <input type="number" readOnly value={Number(sc.duration)} title="A hook card is always this long"
                        style={{ width: 52, padding: "4px 6px", borderRadius: 6, fontSize: 12, border: "1px solid var(--st-edge, rgba(255,255,255,0.12))", background: "var(--onyx-bg)", color: "var(--onyx-text)" }} />
                      <span style={{ fontSize: 11, opacity: 0.6 }}>s, fixed</span>
                    </>
                  ) : spec.type === "discrete" ? (
                    spec.values.map((s) => (
                      <button
                        key={s}
                        className={"sceneSmallBtn" + (effectiveSceneDuration(sc.duration, spec) === s ? " primary" : "")}
                        onClick={(e) => { e.stopPropagation(); updateField(sc.id, "duration", s); }}
                        style={{ minWidth: 34 }}
                      >
                        {s}s
                      </button>
                    ))
                  ) : (
                    <>
                      <input
                        type="number"
                        min={spec.min}
                        max={spec.max}
                        step={1}
                        value={effectiveSceneDuration(sc.duration, spec)}
                        onChange={(e) => {
                          const v = Math.min(spec.max, Math.max(spec.min, Number(e.target.value) || spec.default));
                          updateField(sc.id, "duration", v);
                        }}
                        style={{
                          width: 52, padding: "4px 6px", borderRadius: 6, fontSize: 12,
                          border: "1px solid var(--st-edge, rgba(255,255,255,0.12))", background: "var(--onyx-bg)", color: "var(--onyx-text)",
                        }}
                      />
                      <input
                        type="range"
                        min={spec.min}
                        max={spec.max}
                        step={1}
                        value={effectiveSceneDuration(sc.duration, spec)}
                        onChange={(e) => updateField(sc.id, "duration", Number(e.target.value))}
                        style={{ flex: 1, maxWidth: 100 }}
                      />
                      <span style={{ fontSize: 11, opacity: 0.6 }}>{spec.min}-{spec.max}s</span>
                    </>
                  )}
                </div>
              );
            })()}

            {/* durationShortfall: set by Create.jsx's bulk-generation poll
                loop and EditorV2.jsx's regenerateScene when the model's real
                delivered clip comes back meaningfully shorter than the
                scene's narration actually needs (see both call sites' own
                comments). render.js's addVoiceover() will freeze-pad that
                gap to protect the narration -- correct behavior, but this
                makes sure it's never silent. Purely informational: doesn't
                block Save/Export, matches this panel's existing
                notice-only style (see the Veo note just above) rather than
                a hard error state. */}
            {sc.durationShortfall && (
              <div
                style={{
                  display: "flex", alignItems: "center", gap: 6, fontSize: 11,
                  color: "#f0b429", background: "rgba(240,180,41,0.12)",
                  border: "1px solid rgba(240,180,41,0.3)", borderRadius: 6,
                  padding: "5px 8px", marginTop: -4, marginBottom: 8,
                }}
                onClick={(e) => e.stopPropagation()}
                title="The AI model delivered a shorter clip than this scene's narration needs. The extra time will be filled with a frozen last frame during export."
              >
                <span>⚠️</span>
                <span>
                  Clip came back short ({Number(sc.durationShortfallDelivered).toFixed(1)}s vs {Number(sc.durationShortfallExpected).toFixed(1)}s needed) — the gap will freeze the last frame. Try regenerating.
                </span>
              </div>
            )}

            {/* Set by utils/lipSyncState.js's voiceoverReplacedChanges when a
                lip-synced scene gets a new voiceover: the clip's own audio
                (the old narration) is muted so export doesn't play both. */}
            {sc.voiceoverChangedAfterLipSync && (
              <div
                style={{
                  display: "flex", alignItems: "center", gap: 6, fontSize: 11,
                  color: "#f0b429", background: "rgba(240,180,41,0.12)",
                  border: "1px solid rgba(240,180,41,0.3)", borderRadius: 6,
                  padding: "5px 8px", marginTop: -4, marginBottom: 8,
                }}
                onClick={(e) => e.stopPropagation()}
                title="This scene's video was lip-synced to its previous voiceover. Its own audio is muted so the old and new narration don't play together."
              >
                <span>⚠️</span>
                <span>Voiceover changed — run Lip-sync again to re-sync. The clip's own audio is muted until then.</span>
              </div>
            )}

            {/* ── 1080p upgrade (wan-2.7 only) ── */}
            {/* Real user choice, not a per-model force like wan-2.5's 480p --
                default stays 720p ($0.10/s); checking this sends
                resolution: "1080p" through to getSceneCost (real charge:
                $0.15/s) and the provider payload's resolution field. */}
            {supports1080pUpgrade && !toon && (
              <label
                style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8, fontSize: 12, cursor: "pointer" }}
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="checkbox"
                  checked={sc.resolution === "1080p"}
                  onChange={(e) => updateField(sc.id, "resolution", e.target.checked ? "1080p" : "720p")}
                />
                Upgrade to 1080p (+50% cost, about 20 credits/s)
              </label>
            )}

            {/* ── Resolution choice (seedance-2.5 today: real 480p/720p
                enum, distinct from wan-2.7's binary upgrade-toggle above --
                see resolutionOptions' own comment in EditorV2.jsx) ── */}
            {resolutionOptions && !toon && (
              <div
                style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}
                onClick={(e) => e.stopPropagation()}
              >
                <span style={{ fontSize: 12, opacity: 0.7, marginRight: 2 }}>Resolution:</span>
                {resolutionOptions.values.map((v) => (
                  <button
                    key={v}
                    className={"sceneSmallBtn" + ((sc.resolution || resolutionOptions.default) === v ? " primary" : "")}
                    onClick={(e) => { e.stopPropagation(); updateField(sc.id, "resolution", v); }}
                  >
                    {v}
                  </button>
                ))}
              </div>
            )}

            {/* ── Talking presenter resolution (768p default, 480p cheaper) ── */}
            {isPresenter && (
              <div
                style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8, flexWrap: "wrap" }}
                onClick={(e) => e.stopPropagation()}
              >
                <span style={{ fontSize: 12, opacity: 0.7, marginRight: 2 }}>Resolution:</span>
                {[{ id: "768P", label: "768p" }, { id: "480P", label: "480p (cheaper)" }].map((r) => {
                  const credits = sc.id === shownId && estimate?.presenter ? estimate.resolutions?.find((x) => x.id === r.id)?.credits : null;
                  return (
                    <button
                      key={r.id}
                      className={"sceneSmallBtn" + ((sc.presenterResolution || DEFAULT_PRESENTER_RESOLUTION) === r.id ? " primary" : "")}
                      onClick={(e) => { e.stopPropagation(); updateField(sc.id, "presenterResolution", r.id); }}
                    >
                      {r.label}{credits != null ? ` · ${credits} cr` : ""}
                    </button>
                  );
                })}
              </div>
            )}

            {/* ── Live credit estimate (2026-08-08) -- only shown for the
                active scene, since the estimate fetch is keyed on the
                ACTIVE scene's duration/resolution (see the useEffect above)
                -- showing it on every scene card would either be wrong for
                inactive scenes or require one fetch per scene. Always a
                concrete number (never "auto"): seedance-2.5's duration/
                aspect-ratio pickers never offer "auto" as a value at all
                (2026-08-08 decision), so whatever's currently selected is
                already the exact value that would be billed. ── */}
            {sc.id === shownId && isPresenter && !card && (
              <div style={{ fontSize: 12, marginBottom: 8, opacity: 0.85 }} onClick={(e) => e.stopPropagation()}>
                {estimateLoading ? (
                  <span style={{ opacity: 0.5 }}>Estimated cost: calculating…</span>
                ) : !estimate?.presenter ? (
                  <span style={{ opacity: 0.5 }}>Estimated cost: {UNPRICED_TEXT}</span>
                ) : estimate.blocker ? (
                  <span style={{ color: "#f87171" }}>{estimate.blocker}</span>
                ) : (
                  <>
                    <span style={{ opacity: 0.6 }}>Estimated cost: </span>
                    <span style={{ fontWeight: 600, color: "#fbbf24" }}>
                      {estimate.secondsSource === "estimated" ? "about " : ""}{estimate.total} credits
                      <span style={{ fontWeight: 400, opacity: 0.8 }}> (incl. {estimate.startFrameCredits} for the start frame, {estimate.lipSyncCredits} for lip-sync)</span>
                    </span>
                    <div style={{ fontSize: 11, opacity: 0.65, marginTop: 3, lineHeight: 1.4 }}>
                      {estimate.secondsSource === "estimated"
                        ? `${estimate.character}'s voiceover will be made first from the narration (about ${estimate.billedSeconds}s).`
                        : `${estimate.billedSeconds}s of speech${estimate.padded ? " (under 5s, so padded to 5s)" : ""}.`}
                    </div>
                    {estimate.lengthWarning && (
                      <div style={{ fontSize: 11, color: "#f0b429", marginTop: 3 }}>{estimate.lengthWarning}</div>
                    )}
                  </>
                )}
              </div>
            )}
            {!card && sc.id === shownId && !isPresenter && !isStock && ambF.regenerate && (
              <ScenePrice loading={estimateLoading} estimate={estimate} free={isFreeVideoModel(regenModel, ambassador)} />
            )}

            {/* ── Narration (both modes) ── */}
            {/* @Tag support added here alongside action's (character-voice
                auto-assignment build, 2026-08-07): a leading @Tag in
                narration now drives TTS voice lookup at generation time
                (see lib/sceneDefaults.js's applyDefaultVoiceToScenes) --
                analyse.js's system prompt was extended to emit this same
                "@Tag: spoken words" shape when a script attributes a line
                to a specific tagged character. Deliberately NOT gated on
                supportsRefs the way action's CharacterTagTextarea below is
                -- that gate exists because action's tags feed Kling's
                elements[] (a video-model capability), but narration's tags
                only ever drive voice selection, which has nothing to do
                with which video model is selected. Gating this on
                supportsRefs would wrongly disable narration tagging
                whenever a non-refs model (e.g. Wan 2.5) is picked. */}
            <div
              style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--onyx-text-dim)", marginBottom: 4 }}
              onClick={(e) => e.stopPropagation()}
            >
              Narration <HelpTooltip topic="narration" />
              {!toon && index === 0 && String(sc.narration || "").trim() ? (   // hooks cost a credit
                <button
                  type="button"
                  onClick={() => setHookSceneId(sc.id)}
                  style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, cursor: "pointer", border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-surface)", color: "var(--onyx-text)" }}
                  title="Write three alternative openings for this scene"
                >
                  ✨ 3 hooks
                </button>
              ) : null}
            </div>
            {String(hookSceneId) === String(sc.id) ? (() => {
              // Only the opening sentence is rewritten; the rest of the narration is left exactly as it is.
              const req = narrationOpeningRequest(scenes, index);
              return (
                <HookPicker
                  open
                  onClose={() => setHookSceneId(null)}
                  script={req.script}
                  context={req.context}
                  mode="opening"
                  replacing={req.script}
                  onPick={(text) => updateField(sc.id, "narration", applyNarrationHook(sc.narration || "", text))}
                />
              );
            })() : null}
            {parseLeadingSpeakerTag(sc.narration).length > 0 && (
              <div
                style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 4 }}
                onClick={(e) => e.stopPropagation()}
              >
                {parseLeadingSpeakerTag(sc.narration).map((name) => {
                  const known = characters.some((c) => normalizeTagName(c.name) === normalizeTagName(name));
                  return (
                    <span
                      key={name}
                      title={known ? `${name} -- voice applied to this scene's narration if set` : `"${name}" doesn't match a saved character`}
                      style={{
                        fontSize: 11, padding: "2px 7px", borderRadius: 999,
                        background: known ? "rgba(0,210,255,0.15)" : "rgba(248,113,113,0.15)",
                        color: known ? "var(--st-acc, #00d2ff)" : "#f87171",
                        border: `1px solid ${known ? "rgba(0,210,255,0.35)" : "rgba(248,113,113,0.35)"}`,
                      }}
                    >
                      @{name}
                    </span>
                  );
                })}
              </div>
            )}
            <CharacterTagTextarea
              highlightAsterisks
              placeholder="Narration"
              value={sc.narration || ""}
              onChange={(text) => updateField(sc.id, "narration", text)}
              onClick={(e) => e.stopPropagation()}
              characters={characters}
            />
            {onRedoToon && sc.storyRecipe?.toon && (
              <button type="button" className="sceneSmallBtn primary" style={{ margin: "6px 0" }} onClick={(e) => { e.stopPropagation(); onRedoToon(sc.id); }}>
                Redo this cartoon scene
              </button>
            )}
            {onRedoScene && canRedo(sc) && (
              <button type="button" className="sceneSmallBtn primary" style={{ margin: "6px 0" }} onClick={(e) => { e.stopPropagation(); onRedoScene(sc.id); }}>
                Redo this scene
              </button>
            )}

            {/* ── AI mode fields ── */}
            {!isStock && (
              <>
                {!toon && (<>
                {parseTaggedNames(sc.action).length > 0 && (
                  <div
                    style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 4, opacity: supportsRefs ? 1 : 0.4 }}
                    onClick={(e) => e.stopPropagation()}
                    title={supportsRefs ? undefined : `${regenOptions.find(o => o.id === regenModel)?.label || regenModel} doesn't support character reference images -- tags are ignored`}
                  >
                    {parseTaggedNames(sc.action).map((name) => {
                      const known = characters.some((c) => normalizeTagName(c.name) === normalizeTagName(name));
                      return (
                        <span
                          key={name}
                          title={known ? name : `"${name}" doesn't match a saved character`}
                          style={{
                            fontSize: 11, padding: "2px 7px", borderRadius: 999,
                            background: known ? "rgba(0,210,255,0.15)" : "rgba(248,113,113,0.15)",
                            color: known ? "var(--st-acc, #00d2ff)" : "#f87171",
                            border: `1px solid ${known ? "rgba(0,210,255,0.35)" : "rgba(248,113,113,0.35)"}`,
                          }}
                        >
                          @{name}
                        </span>
                      );
                    })}
                  </div>
                )}
                {/* Only surfaced when a tagged character actually has reference
                    photos -- a scene tagging a character with none, or no tag
                    at all, has nothing for this to apply to. Backend precedence
                    (routes/kling.js/resolveTaggedEntities.js): this per-scene
                    value beats the character's own stored default when set;
                    unset (the default, "Use character default") lets each
                    tagged character in the scene fall back to its own setting. */}
                {!isPresenter && parseTaggedNames(sc.action).some((name) =>
                  characters.some((c) => normalizeTagName(c.name) === normalizeTagName(name) && (c.character_reference_images || []).length > 0)
                ) && (
                  <div style={{ marginBottom: 4 }} onClick={(e) => e.stopPropagation()}>
                    <select
                      value={sc.referenceMode || ""}
                      onChange={(e) => updateField(sc.id, "referenceMode", e.target.value || null)}
                      disabled={!supportsRefs}
                      title={supportsRefs
                        ? "Whether this scene's tagged character(s) generate from the prompt (Scene Accuracy) or anchor the video to their reference photo (Character Consistency). Defaults to each character's own setting."
                        : `${regenOptions.find(o => o.id === regenModel)?.label || regenModel} doesn't support character reference images`}
                      style={{
                        fontSize: 11, padding: "3px 6px", borderRadius: 6,
                        border: "1px solid var(--st-edge, rgba(255,255,255,0.12))",
                        background: "var(--onyx-bg)", color: "var(--onyx-text-faint)",
                        opacity: supportsRefs ? 1 : 0.4,
                      }}
                    >
                      <option value="">Reference: use character default</option>
                      <option value="scene_accuracy">Reference: scene accuracy</option>
                      <option value="character_consistency">Reference: character consistency</option>
                    </select>
                  </div>
                )}
                <CharacterTagTextarea
                  placeholder="Action / Background"
                  value={sc.action || ""}
                  onChange={(text) => updateField(sc.id, "action", text)}
                  onClick={(e) => e.stopPropagation()}
                  characters={characters}
                  autocompleteDisabled={!supportsRefs}
                />
                <PromptHelper value={sc.action || ""} onChange={(text) => updateField(sc.id, "action", text)} />

                {/* Scene start frame (scene start frames build): Kling 3 Pro
                    scenes with a Character consistency character get a still
                    of the character in this scene's setting as their opening
                    frame (routes/kling.js planStartFrames). "Continue from
                    previous scene" skips it and starts from the previous
                    scene's last frame instead, for continuity. */}
                {!isPresenter && index > 0 && previousSceneVideoUrl(scenes, index) && (
                  <label
                    style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--onyx-text-dim)", margin: "4px 0", cursor: "pointer" }}
                    onClick={(e) => e.stopPropagation()}
                    title="Start this scene from the last frame of the previous scene, so the two join up. Turn off to give this scene its own setting."
                  >
                    <input
                      type="checkbox"
                      checked={!!sc.continueFromPrevious}
                      onChange={(e) => updateField(sc.id, "continueFromPrevious", e.target.checked)}
                    />
                    Continue from previous scene
                  </label>
                )}
                {sc.id === shownId && (estimate?.startFrameApplies || (estimate?.presenter && !estimate.blocker)) && (
                  <div style={{ fontSize: 11, color: "var(--onyx-text-dim)", margin: "4px 0 6px" }} onClick={(e) => e.stopPropagation()}>
                    <div style={{ marginBottom: 4, lineHeight: 1.4 }}>
                      {estimate?.presenter
                        ? "Start frame: a still of your character in this scene's setting, which Talking presenter animates."
                        : "Start frame: a still of your character in this scene's setting opens the video."}
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {(estimate.startFrameModels || []).map((m) => {
                        const selected = (sc.startFrameModel || "seedream-4.5") === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            className="sceneSmallBtn"
                            onClick={() => updateField(sc.id, "startFrameModel", m.id)}
                            style={{ borderColor: selected ? "var(--onyx-cyan)" : undefined, color: selected ? "var(--onyx-cyan)" : undefined }}
                          >
                            {m.id === "nano-banana-2" ? "High quality" : "Standard"} · {m.credits} cr
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div
                  style={{
                    marginTop: 8,
                    padding: "8px 10px",
                    borderRadius: 8,
                    background: "var(--onyx-inset)",
                    border: `1px solid ${(sc.sourceImageUrl || "").trim() ? "rgba(0,210,255,0.4)" : "var(--st-edge, rgba(255,255,255,0.08))"}`,
                    opacity: supportsStartImage ? 1 : 0.65,
                  }}
                  onClick={(e) => e.stopPropagation()}
                  title={supportsStartImage ? undefined : `${regenOptions.find(o => o.id === regenModel)?.label || regenModel} doesn't support a start image`}
                >
                  <div style={{ fontSize: 11, opacity: 0.6, marginBottom: 4 }}>Start Image</div>
                  {(sc.sourceImageUrl || "").trim() && (
                    <div style={{ position: "relative", marginBottom: 8 }}>
                      <img
                        src={sc.sourceImageUrl}
                        alt="Start image"
                        style={{ width: "100%", borderRadius: 6, maxHeight: 100, objectFit: "cover", display: "block" }}
                      />
                      <button
                        onClick={() => updateField(sc.id, "sourceImageUrl", "")}
                        disabled={!supportsStartImage}
                        style={{
                          position: "absolute", top: 4, right: 4, background: "var(--onyx-inset)",
                          border: "none", borderRadius: "50%", color: "#fff", cursor: "pointer",
                          width: 20, height: 20, fontSize: 12, lineHeight: "20px", padding: 0, textAlign: "center",
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                    <label style={{ display: "inline-block" }}>
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        disabled={!supportsStartImage}
                        onChange={(e) => handleUploadSourceImage(sc.id, e.target.files?.[0])}
                      />
                      <span
                        className="sceneSmallBtn"
                        style={{ cursor: supportsStartImage ? "pointer" : "not-allowed", display: "inline-block" }}
                      >
                        {uploadingSourceImage[`${sc.id}:sourceImageUrl`] ? "Uploading…" : "Upload image"}
                      </span>
                    </label>
                    {supportsAddLogo && supportsStartImage && (
                      <button type="button" className="sceneSmallBtn" onClick={() => setLogoSceneId(sc.id)}>Add your logo</button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={sc.sourceImageUrl || ""}
                    onChange={(e) => updateField(sc.id, "sourceImageUrl", e.target.value)}
                    placeholder="Or paste a direct image URL"
                    disabled={!supportsStartImage}
                    style={{
                      width: "100%",
                      padding: "6px 8px",
                      borderRadius: 6,
                      border: "1px solid var(--st-edge, rgba(255,255,255,0.12))",
                      background: "var(--onyx-bg)",
                      color: "var(--onyx-text)",
                      fontSize: 12,
                      boxSizing: "border-box",
                    }}
                  />
                  {supportsStartImage && (
                    <FrameShapeNotice url={(sc.sourceImageUrl || "").trim()} limits={imageLimits} ratio={aspectRatio}
                      onFitted={(url) => updateField(sc.id, "sourceImageUrl", url)} />
                  )}
                </div>

                <div
                  style={{
                    marginTop: 8,
                    padding: "8px 10px",
                    borderRadius: 8,
                    background: "var(--onyx-inset)",
                    border: `1px solid ${(sc.endImageUrl || "").trim() ? "rgba(0,210,255,0.4)" : "var(--st-edge, rgba(255,255,255,0.08))"}`,
                    opacity: supportsEndFrame ? 1 : 0.65,
                  }}
                  onClick={(e) => e.stopPropagation()}
                  title={supportsEndFrame ? undefined : `${regenOptions.find(o => o.id === regenModel)?.label || regenModel} doesn't support an end frame`}
                >
                  <div style={{ fontSize: 11, opacity: 0.6, marginBottom: 4 }}>End Frame</div>
                  {(sc.endImageUrl || "").trim() && (
                    <div style={{ position: "relative", marginBottom: 8 }}>
                      <img src={sc.endImageUrl} alt="End frame" style={{ width: "100%", borderRadius: 6, maxHeight: 100, objectFit: "contain", display: "block" }} />
                      <button
                        onClick={() => updateField(sc.id, "endImageUrl", "")}
                        aria-label="Remove end frame"
                        style={{ position: "absolute", top: 4, right: 4, background: "var(--onyx-inset)", border: "none", borderRadius: "50%", color: "#fff", cursor: "pointer", width: 20, height: 20, fontSize: 12, lineHeight: "20px", padding: 0, textAlign: "center" }}
                      >
                        ✕
                      </button>
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
                    <label style={{ display: "inline-block" }}>
                      <input type="file" accept="image/*" style={{ display: "none" }} disabled={!supportsEndFrame}
                        onChange={(e) => handleUploadSourceImage(sc.id, e.target.files?.[0], "endImageUrl")} />
                      <span className="sceneSmallBtn" style={{ cursor: supportsEndFrame ? "pointer" : "not-allowed", display: "inline-block" }}>
                        {uploadingSourceImage[`${sc.id}:endImageUrl`] ? "Uploading…" : "Upload image"}
                      </span>
                    </label>
                    {supportsAddLogo && supportsEndFrame && (
                      <button type="button" className="sceneSmallBtn" onClick={() => setLogoSceneId(sc.id)}>Add your logo</button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={sc.endImageUrl || ""}
                    onChange={(e) => updateField(sc.id, "endImageUrl", e.target.value)}
                    placeholder="Or paste a direct image URL"
                    disabled={!supportsEndFrame}
                    style={{
                      width: "100%",
                      padding: "6px 8px",
                      borderRadius: 6,
                      border: "1px solid var(--st-edge, rgba(255,255,255,0.12))",
                      background: "var(--onyx-bg)",
                      color: "var(--onyx-text)",
                      fontSize: 12,
                      boxSizing: "border-box",
                    }}
                  />
                  {supportsEndFrame && (
                    <FrameShapeNotice url={(sc.endImageUrl || "").trim()} limits={imageLimits} ratio={aspectRatio}
                      onFitted={(url) => updateField(sc.id, "endImageUrl", url)} />
                  )}
                  {supportsEndFrame && endFrameNeedsStart({
                    model: regenModel, endUrl: sc.endImageUrl, startUrl: supportsStartImage ? sc.sourceImageUrl : "",
                    continues: !!(sc.continueFromPrevious && previousSceneVideoUrl(scenes, index)),
                    tagged: parseTaggedNames(sc.action).length > 0,
                  }) && (
                    <div role="alert" style={{ fontSize: 12, color: "#f5a524", marginTop: 6 }}>
                      An end frame needs a start image.
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                        {sc.mediaType === "image" && (sc.mediaUrl || sc.url) && (
                          <button type="button" className="sceneSmallBtn" onClick={() => updateField(sc.id, "sourceImageUrl", sc.mediaUrl || sc.url)}>Use this scene's picture</button>
                        )}
                        {index > 0 && previousSceneVideoUrl(scenes, index) && (
                          <button type="button" className="sceneSmallBtn" onClick={() => updateField(sc.id, "continueFromPrevious", true)}>Continue from previous scene</button>
                        )}
                        <label style={{ display: "inline-block" }}>
                          <input type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => handleUploadSourceImage(sc.id, e.target.files?.[0])} />
                          <span className="sceneSmallBtn" style={{ cursor: "pointer", display: "inline-block" }}>Upload a start image</span>
                        </label>
                      </div>
                    </div>
                  )}
                  {!supportsAddLogo && logoModels && (
                    <div style={{ fontSize: 11, opacity: 0.6, marginTop: 6 }}>To end on your logo, pick {logoModels}.</div>
                  )}
                </div>

                </>)}

                {sc.mediaType === "video" && (
                  <div
                    style={{ marginTop: 8, padding: 10, border: "0.5px solid var(--onyx-hairline-strong)", borderRadius: 10, background: "var(--onyx-surface)" }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 6 }}>Clip Audio</div>
                    <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, fontSize: 12 }}>
                      <input
                        type="checkbox"
                        checked={!!sc.sourceAudioMuted}
                        onChange={(e) => updateField(sc.id, "sourceAudioMuted", e.target.checked)}
                      />
                      Mute source clip audio
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={typeof sc.sourceAudioVolume === "number" ? sc.sourceAudioVolume : 100}
                      onChange={(e) => updateField(sc.id, "sourceAudioVolume", Number(e.target.value))}
                      disabled={!!sc.sourceAudioMuted}
                      style={{ width: "100%" }}
                    />
                    <div style={{ fontSize: 12, opacity: 0.75, marginTop: 6 }}>
                      {sc.sourceAudioMuted
                        ? "Muted"
                        : `${typeof sc.sourceAudioVolume === "number" ? sc.sourceAudioVolume : 100}%`}
                    </div>
                  </div>
                )}

                {sc.mediaType === "video" && (
                  <div
                    style={{ marginTop: 8, padding: 10, border: "0.5px solid var(--onyx-hairline-strong)", borderRadius: 10, background: "var(--onyx-surface)", fontSize: 12 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div style={{ opacity: 0.8, marginBottom: 6 }}>Trim Clip</div>
                    <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      Start: {sc.trimStart ?? 0}s
                      <input
                        type="range"
                        min="0"
                        max={sc.trimEnd ?? 30}
                        step="0.1"
                        value={sc.trimStart ?? 0}
                        onChange={(e) => updateField(sc.id, "trimStart", Number(e.target.value))}
                        style={{ flex: 1 }}
                      />
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      End: {sc.trimEnd ?? "full"}s
                      <input
                        type="range"
                        min={sc.trimStart ?? 0}
                        max="120"
                        step="0.1"
                        value={sc.trimEnd ?? 30}
                        onChange={(e) => updateField(sc.id, "trimEnd", Number(e.target.value))}
                        style={{ flex: 1 }}
                      />
                    </label>
                  </div>
                )}
              </>
            )}

            {/* ── Stock mode fields ── */}
            {isStock && (
              <div onClick={(e) => e.stopPropagation()}>
                {/* Selected media preview */}
                {sc.url && (
                  <div style={{ position: "relative", marginBottom: 10, marginTop: 8 }}>
                    <SceneStill
                      picture={sc.thumbnail || (sc.mediaType === "image" ? sc.url : "")}
                      video={sc.url}
                      alt="Selected media"
                      style={{ width: "100%", borderRadius: 8, maxHeight: 120, objectFit: "cover", display: "block" }}
                    />
                    <button
                      onClick={() => handleClearMedia(sc.id)}
                      style={{
                        position: "absolute",
                        top: 4,
                        right: 4,
                        background: "var(--onyx-inset)",
                        border: "none",
                        borderRadius: "50%",
                        color: "#fff",
                        cursor: "pointer",
                        width: 22,
                        height: 22,
                        fontSize: 13,
                        lineHeight: "22px",
                        padding: 0,
                        textAlign: "center",
                      }}
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* Pexels search */}
                <div style={{ display: "flex", gap: 6, marginBottom: 8, marginTop: 8 }}>
                  <input
                    type="text"
                    placeholder="Search Pexels videos…"
                    value={stockQuery[sc.id] || ""}
                    onChange={(e) => setStockQuery((prev) => ({ ...prev, [sc.id]: e.target.value }))}
                    onKeyDown={(e) => { if (e.key === "Enter") handleStockSearch(sc.id); }}
                    style={{
                      flex: 1,
                      padding: "6px 8px",
                      borderRadius: 6,
                      border: "1px solid var(--st-edge, rgba(255,255,255,0.12))",
                      background: "var(--onyx-bg)",
                      color: "var(--onyx-text)",
                      fontSize: 12,
                    }}
                  />
                  <button
                    className="sceneSmallBtn primary"
                    disabled={stockSearching[sc.id]}
                    onClick={() => handleStockSearch(sc.id)}
                    style={{ minWidth: 56 }}
                  >
                    {stockSearching[sc.id] ? "…" : "Search"}
                  </button>
                </div>

                {/* Results grid */}
                {(stockResults[sc.id] || []).length > 0 && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4, marginBottom: 8 }}>
                    {(stockResults[sc.id] || []).map((video) => (
                      <div
                        key={video.id}
                        onClick={() => handleSelectStock(sc.id, video)}
                        style={{
                          cursor: "pointer",
                          borderRadius: 6,
                          overflow: "hidden",
                          border: sc.url === video.url ? "2px solid #00d2ff" : "2px solid transparent",
                          aspectRatio: "9/16",
                          background: "var(--onyx-inset)",
                        }}
                      >
                        <img
                          src={video.thumb}
                          alt=""
                          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Upload */}
                <label style={{ display: "inline-block", marginBottom: 4 }}>
                  <input
                    type="file"
                    accept="video/*,image/*"
                    style={{ display: "none" }}
                    onChange={(e) => { handleUpload(sc.id, e.target.files?.[0]); e.target.value = ""; }}
                  />
                  <span className="sceneSmallBtn" style={{ cursor: "pointer", display: "inline-block" }}>
                    {uploadingScene[sc.id] ? "Uploading…" : "Upload file"}
                  </span>
                </label>
                <div style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 11, color: "var(--onyx-text-faint)", marginBottom: 4 }}>
                    Or paste a direct video/image URL
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      type="text"
                      placeholder="https://example.com/video.mp4"
                      style={{ flex: 1, padding: "6px 10px", borderRadius: 6, border: "0.5px solid var(--onyx-hairline-strong)", background: "var(--chip-bg)", color: "var(--onyx-text)", fontSize: 12, fontFamily: "inherit" }}
                      onBlur={e => {
                        const url = e.target.value.trim();
                        if (url && !applyDirectUrl(sc.id, url)) e.target.value = "";
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ── Captions toggle (both modes) ── */}
            <div
              style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, fontSize: 12 }}
              onClick={(e) => e.stopPropagation()}
            >
              <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={sc.captionsEnabled ?? true}
                  onChange={(e) => updateField(sc.id, "captionsEnabled", e.target.checked)}
                />
                Show captions on canvas
              </label>
            </div>

            {/* ── Fill/Fit toggle ── When this scene's source doesn't match
                the reel's aspect ratio, "Fill" (default, since 2026-08-29)
                crops to cover so the frame is always filled edge-to-edge --
                no scene-generation flow (Campaign Generator, PPT-to-Video,
                Video-to-Reel, Text-to-Video) ever set fitMode explicitly, so
                under the old "fit" default every AI/upload-generated scene
                silently pillarboxed regardless of the reel's ratio, in both
                the live preview and the real export. "Fit (bars)" remains
                available as an explicit per-scene opt-in for anyone who
                wants to guarantee no part of the subject is ever cropped. */}
            <div
              style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, fontSize: 11 }}
              onClick={(e) => e.stopPropagation()}
            >
              <span style={{ color: "var(--onyx-text-faint)" }}>Aspect mismatch:</span>
              {[["fit", "Fit (bars)"], ["fill", "Fill (crop)"]].map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => updateField(sc.id, "fitMode", key)}
                  style={{
                    padding: "3px 8px", borderRadius: 5, fontSize: 11, cursor: "pointer",
                    border: (sc.fitMode || "fill") === key ? "1px solid var(--onyx-cyan)" : "1px solid var(--onyx-hairline-strong)",
                    background: (sc.fitMode || "fill") === key ? "rgba(77,208,255,0.12)" : "transparent",
                    color: (sc.fitMode || "fill") === key ? "var(--onyx-cyan)" : "var(--onyx-text-dim)",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="sceneMetaRow">
              <span className="meta">
                {sc.savedAt ? `Saved: ${new Date(sc.savedAt).toLocaleTimeString()}` : "Not saved"}
              </span>
              <span className="meta">
                {sc.generatedAt
                  ? `Generated: ${new Date(sc.generatedAt).toLocaleTimeString()}`
                  : "Not generated"}
              </span>
              {sc.voiceoverStale ? <span className="meta">Voiceover out of date</span> : null}
            </div>
            <div className="onyx-scene-actions" onClick={e => e.stopPropagation()}>
            {/* ── Upscale panel ── */}
            {!toon && onUpscaleScene && ambF.upscale && upscaleOpen[sc.id] && (() => {
              const modelId = upscaleModel[sc.id] || "topaz";
              const cap = upscaleCapabilities[modelId];
              const control = cap?.uiControl;
              const param = upscaleParam[sc.id]?.[modelId] || {};
              const setParam = (next) => setUpscaleParam(p => ({ ...p, [sc.id]: { ...(p[sc.id] || {}), [modelId]: { ...param, ...next } } }));

              return (
                <div
                  style={{ marginBottom: 8, padding: 8, borderRadius: 8, border: "1px solid var(--st-edge, rgba(255,255,255,0.12))", background: "var(--st-well, rgba(255,255,255,0.03))" }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <select
                    value={modelId}
                    onChange={(e) => setUpscaleModel(p => ({ ...p, [sc.id]: e.target.value }))}
                    style={{ width: "100%", marginBottom: 6, padding: "4px 8px", borderRadius: 6, fontSize: 12, border: "1px solid var(--st-edge, rgba(255,255,255,0.12))", background: "var(--onyx-bg)", color: "var(--onyx-text)" }}
                  >
                    {Object.entries(upscaleCapabilities).map(([id, m]) => (
                      <option key={id} value={id}>{m.label}</option>
                    ))}
                  </select>

                  {/* Per-model control shape -- deliberately not a uniform
                      dropdown across models (see 2026-08-07 resolution-param
                      audit): Topaz is a continuous factor, SeedVR2/FlashVSR
                      are a resolution enum (both always route to WaveSpeed
                      today -- see routeProvider in routes/upscale.js -- so
                      this shows WaveSpeed's own 720p/1080p/2k/4k labels
                      directly, no translation needed for what's actually
                      wired), Bria is a discrete 2x/4x choice, and Sima Lite
                      has no resolution control at all -- only quality, shown
                      with an explicit label so it doesn't read as a broken
                      selector. */}
                  {control?.type === "factor" && (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span style={{ fontSize: 11, opacity: 0.7 }}>Upscale factor:</span>
                      <input
                        type="range"
                        min={control.min} max={control.max} step={control.step}
                        value={param.upscaleFactor ?? control.default}
                        onChange={(e) => setParam({ upscaleFactor: Number(e.target.value) })}
                        style={{ flex: 1 }}
                      />
                      <span style={{ fontSize: 11, width: 28, textAlign: "right" }}>{param.upscaleFactor ?? control.default}×</span>
                    </div>
                  )}

                  {control?.type === "resolution" && (
                    <select
                      value={param.resolution || control.default}
                      onChange={(e) => setParam({ resolution: e.target.value })}
                      style={{ width: "100%", marginBottom: 6, padding: "4px 8px", borderRadius: 6, fontSize: 12, border: "1px solid var(--st-edge, rgba(255,255,255,0.12))", background: "var(--onyx-bg)", color: "var(--onyx-text)" }}
                    >
                      {control.values.map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
                  )}

                  {control?.type === "discreteFactor" && (
                    <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                      {control.values.map((v) => (
                        <button
                          key={v}
                          className="sceneSmallBtn"
                          style={{ flex: 1, background: (param.desiredIncrease || control.default) === v ? "rgba(124,58,237,0.3)" : undefined }}
                          onClick={() => setParam({ desiredIncrease: v })}
                        >
                          {v}×
                        </button>
                      ))}
                    </div>
                  )}

                  {control?.type === "quality" && (
                    <div style={{ marginBottom: 6 }}>
                      <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 4 }}>
                        No resolution control for this model — quality only
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 11, opacity: 0.7 }}>Quality:</span>
                        <input
                          type="range"
                          min={control.min} max={control.max}
                          value={param.crf ?? control.default}
                          onChange={(e) => setParam({ crf: Number(e.target.value) })}
                          style={{ flex: 1 }}
                        />
                        <span style={{ fontSize: 11, width: 20, textAlign: "right" }}>{param.crf ?? control.default}</span>
                      </div>
                    </div>
                  )}

                  <button
                    className="sceneSmallBtn primary"
                    disabled={!!upscalingScenes[sc.id]}
                    onClick={() => { onUpscaleScene(sc.id, modelId, param); setUpscaleOpen(p => ({ ...p, [sc.id]: false })); }}
                    style={{ width: "100%" }}
                  >
                    Run upscale
                  </button>

                  {/* Keep-both semantics: draftMediaUrl/upscaledMediaUrl are
                      both preserved once an upscale has run -- mediaUrl
                      itself is never touched, so this is purely an informational
                      link to compare, not a "which one is active" switch. */}
                  {sc.upscaledMediaUrl && (
                    <div style={{ fontSize: 11, opacity: 0.7, marginTop: 6 }}>
                      Upscaled version ready — <a href={sc.upscaledMediaUrl} target="_blank" rel="noreferrer" style={{ color: "var(--onyx-cyan)" }}>view</a>
                      {sc.draftMediaUrl && <> · <a href={sc.draftMediaUrl} target="_blank" rel="noreferrer" style={{ color: "var(--onyx-cyan)" }}>view original</a></>}
                    </div>
                  )}
                </div>
              );
            })()}

              {sc.lateResult?.videoUrl && (
                <div role="status" style={{ fontSize: 12, margin: "6px 0" }} onClick={(e) => e.stopPropagation()}>
                  A video you generated finished after this scene's media changed.
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                    <button type="button" className="sceneSmallBtn" onClick={() => applyLate(sc.id)}>Use the finished video</button>
                    <button type="button" className="sceneSmallBtn" onClick={() => updateField(sc.id, "lateResult", null)}>Keep what's here</button>
                  </div>
                </div>
              )}
              {!card && modelPicker}
              <div className="onyx-scene-buttons">
              {!card && !isStock && ambF.regenerate && (
                <button
                  className="sceneSmallBtn primary"
                  disabled={!!generatingScenes[sc.id] || isStillGenerating(sc) || (isPresenter && sc.id === shownId && !!estimate?.presenter && !!estimate?.blocker)}
                  title={isPresenter && sc.id === shownId && estimate?.presenter && estimate?.blocker ? estimate.blocker : undefined}
                  onClick={(e) => {
                    e.stopPropagation();
                    generate(sc, isPresenter);
                  }}
                >
                  {generatingScenes[sc.id]?.status === "submitting"
                    ? "Starting…"
                    : generatingScenes[sc.id]?.status === "polling"
                    ? "Generating…"
                    // Create.jsx's initial pipeline poll can time out client-side
                    // while the job is still likely running server-side, leaving a
                    // scene marked generationPending with no media yet. Gated on
                    // !(mediaUrl || url) rather than trusting the flag alone, so
                    // this can never get stuck once real media actually lands via
                    // any path (regenerate, stock swap, upload) -- none of those
                    // paths explicitly clear the flag, so the flag alone isn't a
                    // reliable signal once media exists.
                    : isStillGenerating(sc) || (sc.generationPending && !(sc.mediaUrl || sc.url))
                    ? "Still generating…"
                    : "Generate"}
                </button>
              )}

              {/* Upscale button (build brief 2026-08-07) -- only meaningful
                  once the scene has real media, since it operates video-in/
                  video-out on the current mediaUrl. Toggles the inline
                  per-model control panel below rather than submitting
                  immediately, since every model's control shape differs
                  (see upscaleCapabilities) and there's no single "just go"
                  action that makes sense across all 5. Stays rendered (just
                  disabled) when there's no media yet, rather than
                  disappearing, so it doesn't read as random flicker while
                  scrubbing between scenes. */}
              {!toon && onUpscaleScene && ambF.upscale && (() => {
                const hasMedia = !!(sc.mediaUrl || sc.url);
                const disabled = !hasMedia || !!upscalingScenes[sc.id];
                return (
                  <button
                    className="sceneSmallBtn"
                    disabled={disabled}
                    title={hasMedia ? undefined : "Generate this scene's media first"}
                    onClick={(e) => { e.stopPropagation(); if (hasMedia) setUpscaleOpen(p => ({ ...p, [sc.id]: !p[sc.id] })); }}
                  >
                    {upscalingScenes[sc.id]?.status === "submitting"
                      ? "Starting…"
                      : upscalingScenes[sc.id]?.status === "polling"
                      ? "Upscaling…"
                      : "Upscale"}
                  </button>
                );
              })()}

              {/* Lip-sync button: syncs the scene's EXISTING video to its
                  voiceover without regenerating it (EditorV2's lipSyncScene
                  -> POST /api/lipsync/generate). Stays rendered but disabled,
                  with the reason in its tooltip, when the scene isn't ready. */}
              {!toon && onLipSyncScene && ambF.lipSync && (() => {
                const busy = lipSyncingScenes[sc.id] || sc.lipSyncJobId;
                const blocker = lipSyncBlocker(sc, !!generatingScenes[sc.id]);
                const estimate = lipSyncCreditEstimate(sc);
                return (
                  <button
                    className="sceneSmallBtn"
                    disabled={!!blocker || !!busy}
                    title={blocker || `Match mouth movement to this scene's voiceover (about ${estimate} credits, refunded if it fails)`}
                    onClick={(e) => { e.stopPropagation(); if (!blocker && !busy) lipSync(sc, estimate); }}
                  >
                    {lipSyncingScenes[sc.id]?.status === "submitting"
                      ? "Starting…"
                      : busy
                      ? "Lip-syncing…"
                      : sc.lipSynced
                      ? "Lip-synced ✓"
                      : blocker
                      ? "Lip-sync"
                      : `Lip-sync · ~${estimate} cr`}
                  </button>
                );
              })()}
              </div>
            </div>
          </div>
        );
      })}
      </div>
      </div>
      {logoSceneId !== null && (
        <AddLogoModal
          ratio={aspectRatio} brandId={brandId}
          canUseStart={supportsStartImage} canUseEnd={supportsEndFrame}
          onUse={(field, url) => updateField(logoSceneId, field, url)}
          onClose={() => setLogoSceneId(null)}
        />
      )}
    </div>
  );
}
