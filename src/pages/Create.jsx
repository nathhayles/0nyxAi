import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { LANDING_IDEA_KEY } from "../data/landingIdea";
import { Navigate, Link, useNavigate } from "react-router-dom";
import HelpTooltip from "../components/HelpTooltip.jsx";
import { generateStoryboardFromScript } from "../lib/createStoryboard";
import StoryReelForm from "../components/StoryReelForm.jsx";
import { templatesAvailable } from "../utils/motionTemplates.js";
import { storyOptions } from "../utils/storyReel.js";
import { supabase } from "../supabaseClient.js";
import BrandSelector from "../components/BrandSelector.jsx";
import TemplateSelectorPill from "../components/TemplateSelectorPill.jsx";
import QuickCreatePanel from "../components/QuickCreatePanel.jsx";
import AutoModelRoutingPreview from "../components/AutoModelRoutingPreview.jsx";
import TalkingPresenterReview from "../components/TalkingPresenterReview.jsx";
import ThemeSelectorPill from "../components/ThemeSelectorPill.jsx";
import { TEMPLATES } from "../data/templates.js";
import { useSpeechInput } from "../hooks/useSpeechInput.js";
import { useCredits } from "../state/CreditsContext.jsx";
import { generateReelTitle } from "../utils/autoTitle.js";
import { STYLE_CHIPS, appendChipModifier } from "../config/styleChips.js";
import PromptHelper from "../components/PromptHelper.jsx";
import { estimateSceneCount, splitByMarkers, defaultWritingMode, writingModeFor, WRITTEN_SCENE_OPTIONS, DEFAULT_WRITTEN_SCENES } from "../utils/sceneEstimate.js";
import { analyseWithCache, wasAnalysed } from "../utils/analysisCache.js";
import { createCost, withAnalysisFee, fetchAutoPreview, autoSubmitBody, reviewConfirmText } from "../utils/createCost.js";
import { ANALYSE_SCRIPT } from "../data/creditPrices.js";
import { purchasesAllowed, NO_CREDITS_TEXT } from "../utils/nativeApp.js";
import { creditErrorMessage } from "../utils/creditErrors.js";
import useAmbassador from "../hooks/useAmbassador.js";
import { ambassadorFeatures, isFreeVideoModel, FREE_FOR_YOU, defaultRatio, filterRatios } from "../utils/ambassador.js";
import { CREATE_RATIO_OPTIONS } from "../data/createRatios.js";
import { DEFAULT_VOICE } from "../utils/defaultVoice.js";
import { MOTION_REFERENCE_ENABLED } from "../utils/motionReference.js";
import { useVideoModels, LONG_SCENE_SECONDS } from "../utils/videoModels.js";
import { defaultVideoModelFor } from "../utils/defaultVideoModel.js";
import TipWrap from "../components/TipWrap.js";
import HookPicker from "../components/HookPicker.jsx";
import { splitOpening, applyOpening } from "../utils/copyWriter.js";

const AUTOSAVE_KEY = "onyx_editor_autosave_v2";

// Video models come from GET /api/kling/models (useVideoModels) -- the
// backend registry is the single source of truth for which models are
// offered, their labels and their real credit ranges. Models that need both
// a start AND end image (requiresStartAndEnd) are left out here: this page
// has no start/end-image UI. They stay reachable from the editor.
// Auto-Model-Routing's picker tile -- only ever shown when autoRoutingEnabled
// (see the capabilities check above) is true. Kept separate from
// the fetched model list itself (rather than appended unconditionally) so the
// default single-model flow's option list is completely unaffected while
// the flag is off.
const AUTO_MODEL_OPTION = {
  id: "auto",
  label: "✨ Auto",
  description: "Best model per scene, picked automatically — you review before generating",
  credits: null,
  creditsLabel: "Cost varies per scene, shown in a review step before you generate",
};

const THEMES = [
  { value: "cinematic", label: "Cinematic" },
  { value: "luxury", label: "Luxury" },
  { value: "dark", label: "Dark & Moody" },
  { value: "motivational", label: "Motivational" },
  { value: "documentary", label: "Documentary" },
  { value: "business", label: "Business" },
  { value: "viral", label: "Viral Reels" },
  { value: "minimal", label: "Minimal" },
  { value: "travel", label: "Travel" },
  { value: "realestate", label: "Real Estate" }
];

function normalizeGeneratedScene(scene, index) {
  const mediaUrl = scene?.mediaUrl || scene?.url || null;
  const mediaType = scene?.mediaType || (typeof mediaUrl === "string" && /\.(mp4|webm|mov|m4v|ogg)(\?|#|$)/i.test(mediaUrl) ? "video" : "image");

  return {
    ...scene,
    id: scene?.id ?? index + 1,
    narration: scene?.narration || "",
    action: scene?.visual_direction || scene?.action || "",
    mode: scene?.mode || "ai",
    savedAt: scene?.savedAt || null,
    generatedAt: scene?.generatedAt || new Date().toISOString(),
    isAiGenerated: !!scene?.isAiGenerated,
    url: mediaUrl,
    mediaUrl,
    mediaType,
    thumbnail: scene?.thumbnail || scene?.stockThumb || mediaUrl || null,
    transitionToNext: scene?.transitionToNext || "cut",
    voiceoverUrl: scene?.voiceoverUrl || scene?.voiceover || null,
    musicUrl: scene?.musicUrl || null,
    stockBaseQuery: scene?.stockBaseQuery || "",
    stockQuery: scene?.stockQuery || scene?.visual_prompt || "",
    stockVariation: scene?.stockVariation || scene?.stockQuery || scene?.visual_prompt || "",
    stockSource: scene?.stockSource || (scene?.visual_type === "stock" ? "stock" : ""),
    stockAssetId: scene?.stockAssetId || null,
    stockThumb: scene?.stockThumb || scene?.thumbnail || mediaUrl || null,
    duration: scene?.duration || 5,
  };
}

// The voiceover the pipeline made for a scene (a Talking presenter scene, or
// one that stayed on the video model, e.g. too long), in the scene fields
// the editor uses -- so the reel keeps it instead of making another.
function jobVoiceover(job) {
  if (!job?.voiceover?.url) return {};
  return {
    voiceoverUrl: job.voiceover.url,
    voiceoverDuration: job.voiceover.duration ?? null,
    voiceoverProvider: job.voiceover.provider || null,
    voiceoverVoice: job.voiceover.voice || null,
    voiceoverVoiceId: job.voiceover.voice || null,
    voiceoverVoiceName: job.character ? `${job.character}'s voice` : null,
    voiceoverSourceText: job.narration || "",
    voiceoverStale: false,
  };
}

function isMobileDevice() {
  return /Android|iPhone|iPad|iPod|Opera Mini|IEMobile|WPDesktop/i.test(navigator.userAgent) || window.innerWidth < 768;
}

// Must match START_FRAME_MODELS in the backend's lib/startFrame.js.
const START_FRAME_OPTIONS = [
  { id: "seedream-4.5", label: "Standard", credits: 6 },
  { id: "nano-banana-2", label: "High quality", credits: 16 },
];

// A collapsible group in the Create page's settings rail. The header shows
// the section's current choices, so a closed section still says what's set.
function SettingsSection({ id, title, summary, open, onToggle, children }) {
  return (
    <section id={`create-section-${id}`} style={{ borderRadius: 12, border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-bg-2)" }}>
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-expanded={open}
        aria-controls={`create-section-${id}-body`}
        style={{
          width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "11px 14px",
          background: "transparent", border: "none", color: "var(--onyx-text)", cursor: "pointer", textAlign: "left",
        }}
      >
        <span style={{ fontWeight: 700, fontSize: 14 }}>{title}</span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: "var(--onyx-text-faint)", textAlign: "right", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {summary}
        </span>
        <span aria-hidden="true" style={{ fontSize: 11, color: "var(--onyx-text-faint)", transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s" }}>▼</span>
      </button>
      {open && (
        <div id={`create-section-${id}-body`} style={{ padding: "0 14px 14px" }}>
          {children}
        </div>
      )}
    </section>
  );
}

export default function CreatePage() {
  const navigate = useNavigate();

  // Auth — must be declared before any conditional returns
  const [session, setSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.innerWidth < 768);
  const [hooksOpen, setHooksOpen] = useState(false);

  // Credits from shared context
  const { balance: credits, refreshCredits } = useCredits();

  // Form state
  // Pre-filled with whatever was typed on the landing page, once.
  const [script, setScript] = useState(() => sessionStorage.getItem(LANDING_IDEA_KEY) || "");
  useEffect(() => { sessionStorage.removeItem(LANDING_IDEA_KEY); }, []);
  // "write": the AI writes the narration for `writtenScenes` scenes.
  // "verbatim": the narration is the script's own words. Selected from the
  // script (writingModeFor) unless the user clicks the other one.
  const [writingChoice, setWritingChoice] = useState(null);
  const writingMode = writingModeFor(script, writingChoice);
  const [writtenScenes, setWrittenScenes] = useState(DEFAULT_WRITTEN_SCENES);
  const [theme, setTheme] = useState("cinematic");
  const [mode, setMode] = useState("standard");
  const [ratio, setRatio] = useState("16:9");
  const [selectedTemplateId, setSelectedTemplateId] = useState(null);
  const [selectedTheme, setSelectedTheme] = useState(null);
  const [brand, setBrand] = useState("");
  const [contentMode, setContentMode] = useState("cinematic"); // "cinematic" | "marketing" — visual-direction style, see backend/routes/analyse.js CONTENT_MODE_COPY
  const [characterLock, setCharacterLock] = useState(false);
  // Scene start frames: quality of the still generated for each Kling 3 Pro
  // scene that tags a Character consistency character (see the backend's
  // lib/startFrame.js). Credits match START_FRAME_MODELS there.
  const [startFrameModel, setStartFrameModel] = useState("seedream-4.5");
  // Talking presenter (backend routes/presenter.js via the pipeline): scenes
  // that tag one character with photos and a linked voice are generated as
  // that character speaking to camera, lip-synced. On by default -- the
  // review step shows every scene's mode and exact cost before any charge.
  const [talkingPresenter, setTalkingPresenter] = useState(true);
  const [presenterResolution, setPresenterResolution] = useState("768P");
  const [presenterReview, setPresenterReview] = useState(null); // { data, loading } while the review modal is open
  const presenterReviewRef = useRef(null); // { resolve, toggle } for the pending review Promise
  const [motionRefUrl, setMotionRefUrl] = useState("");
  const [chosenVideoModel, setVideoModel] = useState(null); // null until the user picks one
  // Auto-Model-Routing (docs/margin-and-feature-scoping-2026-09-08.md Task
  // 2) -- opt-in, flag-gated per Nathan's explicit call not to make this the
  // default path. GET /api/models/capabilities only includes a synthetic
  // {id:"auto", isAutoRouter:true} entry when AUTO_MODEL_ROUTING_ENABLED is
  // true server-side (routes/models.js), so this stays false (and the "Auto"
  // picker tile stays hidden) until Nathan flips that flag.
  const [autoRoutingEnabled, setAutoRoutingEnabled] = useState(false);
  const [modelCapabilities, setModelCapabilities] = useState({});
  // Pipeline-wide resolution, only for a model with a real resolution enum
  // (e.g. HappyWan 480p/720p/1080p). null = that model's own default.
  const [videoResolution, setVideoResolution] = useState(null);
  const [autoModelPreview, setAutoModelPreview] = useState(null); // { scenes, totalCost } | null while the review modal is open
  const autoReviewRef = useRef(null); // { resolve, override } for the pending review Promise
  useEffect(() => {
    if (!session?.access_token) return;
    (async () => {
      try {
        const res = await fetch("/api/models/capabilities", { headers: { Authorization: `Bearer ${session.access_token}` } });
        const data = await res.json();
        setAutoRoutingEnabled(Array.isArray(data) && data.some(m => m.isAutoRouter));
        if (Array.isArray(data)) setModelCapabilities(Object.fromEntries(data.map(m => [m.id, m])));
      } catch (e) {
        console.error("[Create] failed to check auto-routing availability:", e);
      }
    })();
  }, [session?.access_token]);

  // "Storyboard" is the original script/multi-scene flow (untouched below);
  // "quick" is the Style Presets one-click flow (see
  // docs/competitive-feature-parity-scoping.md item 3 -- Higgsfield gap),
  // sharing this page rather than a new route so it reuses the auth/credits
  // gating above instead of duplicating it (2026-08-27 product call).
  const [pageMode, setPageMode] = useState("storyboard");
  // Stick man reels: offered by the server to the superadmin only; the toggle appears only then.
  const [stick, setStick] = useState(null);
  const stillHere = useRef(true);
  useEffect(() => {
    stillHere.current = true;
    Promise.all([templatesAvailable(), storyOptions()]).then(([config, options]) => { if (config && options) setStick({ config, options }); });
    return () => { stillHere.current = false; };
  }, []);
  // Create page settings rail: which collapsible sections are open.
  const [openSections, setOpenSections] = useState({ setup: true, format: true, video: false, characters: false, advanced: false });

  const [loading, setLoading] = useState(false);
  const [progressStep, setProgressStep] = useState("Idle");
  const [progressPercent, setProgressPercent] = useState(0);

  const [error, setError] = useState("");

  const onSpeechTranscript = useCallback((text) => {
    setScript(prev => prev ? prev + " " + text : text);
  }, []);
  const { listening: micListening, supported: micSupported, toggle: micToggle } = useSpeechInput(onSpeechTranscript);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [pipelineId, setPipelineId] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setSessionLoading(false);
    });
  }, []);

  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  function handleTemplateChange(id) {
    setSelectedTemplateId(id);
    if (id) {
      const tpl = TEMPLATES.find(t => t.id === id);
      if (tpl) setRatio(tpl.aspectRatio);
    }
  }

  const selectedTemplate = TEMPLATES.find(t => t.id === selectedTemplateId) || null;

  // Ambassador accounts (src/utils/ambassador.js): every model and option is
  // offered; Pro's free models are marked "Free for you" (within their
  // monthly allowance), everything else shows its normal credit price.
  const { ambassador } = useAmbassador();
  const videoModel = chosenVideoModel ?? defaultVideoModelFor(ambassador);
  const features = ambassadorFeatures(ambassador);
  const allVideoModels = useVideoModels();
  const videoModelOptions = useMemo(() => allVideoModels.filter(m => !m.requiresStartAndEnd), [allVideoModels]);
  // Also catches a ratio set later (e.g. by a template): ambassadors always
  // land on a ratio their exports support.
  useEffect(() => {
    if (ambassador) setRatio((r) => defaultRatio(r, ambassador));
  }, [ambassador, ratio]);
  const ratioOptions = filterRatios(CREATE_RATIO_OPTIONS, ambassador);

  // Auto (when enabled) isn't in the fetched model list -- see AUTO_MODEL_OPTION
  // above and the picker render below, which renders from this combined list.
  const pickerOptions = autoRoutingEnabled && features.autoModel ? [AUTO_MODEL_OPTION, ...videoModelOptions] : videoModelOptions;
  const wordCount = script.trim() ? script.trim().split(/\s+/).length : 0;
  const hasMarkers = splitByMarkers(script).length > 0;
  const showMotionRef = MOTION_REFERENCE_ENABLED && mode === "ai" && videoModel === "kling-2.6-pro";
  const estimatedScenes = estimateSceneCount(script, { writingMode, sceneCount: writtenScenes });
  const selectedModelOption = pickerOptions.find(m => m.id === videoModel) || videoModelOptions[0] || { id: videoModel, label: "Loading models…", credits: 0, creditsLabel: "" };
  const resolutionOptions = videoModel === "auto" ? null : (modelCapabilities[videoModel]?.resolutionOptions || null);
  const effectiveResolution = resolutionOptions
    ? (resolutionOptions.values.includes(videoResolution) ? videoResolution : resolutionOptions.default)
    : null;
  // Per-scene credits for the pre-generate "enough credits?" check: the real
  // getSceneCost price of a 10s scene at the chosen resolution (the same
  // upper-bound convention the hardcoded list used), from the backend.
  const [sceneCreditsAt10s, setSceneCreditsAt10s] = useState(null);
  useEffect(() => {
    if (videoModel === "auto" || !session?.access_token) { setSceneCreditsAt10s(null); return; }
    let alive = true;
    const params = new URLSearchParams({ model: videoModel, duration: "10", aspect_ratio: ratio });
    if (effectiveResolution) params.set("resolution", effectiveResolution);
    fetch(`/api/models/estimate-cost?${params}`, { headers: { Authorization: `Bearer ${session.access_token}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (alive) setSceneCreditsAt10s(Number.isFinite(d?.credits) ? d.credits : null); })
      .catch(() => { if (alive) setSceneCreditsAt10s(null); });
    return () => { alive = false; };
  }, [videoModel, effectiveResolution, ratio, session?.access_token]);
  const isAutoModel = videoModel === "auto";
  // Auto's real per-scene cost isn't known client-side until the pre-flight
  // review step below actually calls /api/kling/preview-auto-model (which
  // needs a real /api/analyse result first) -- so this naive
  // scenes-times-flat-credits pre-check is skipped for Auto specifically;
  // the review screen shows the REAL total before any credits are spent,
  // and the server still enforces the real balance check regardless.
  const startFrameEligibleModel = videoModel === "kling-2.6-pro" || isAutoModel;
  // Not with Auto model routing in this version (its own review screen).
  const presenterAvailable = mode === "ai" && !isAutoModel;
  const usePresenter = presenterAvailable && talkingPresenter && features.presenter;
  // The Estimator's total is the backend's own pricing of the planned scenes
  // (POST /api/kling/estimate-script), so it matches the review quote.
  const estimateRequest = mode === "ai" && !isAutoModel && script.trim()
    ? JSON.stringify({
        script, writing_mode: writingMode, scene_count: writtenScenes, model: videoModel,
        ...(effectiveResolution ? { resolution: effectiveResolution } : {}),
        aspect_ratio: ratio, brand_id: brand || null, start_frame_model: startFrameModel,
        character_lock: characterLock, content_mode: contentMode,
        ...(usePresenter ? { talking_presenter: { enabled: true, resolution: presenterResolution } } : {}),
      })
    : null;
  const [quote, setQuote] = useState(null); // { request, data }
  useEffect(() => {
    if (!estimateRequest || !session?.access_token) return;
    let alive = true;
    const timer = setTimeout(() => {
      fetch("/api/kling/estimate-script", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: estimateRequest,
      })
        .then(r => (r.ok ? r.json() : null))
        .then(data => { if (alive && data) setQuote({ request: estimateRequest, data }); })
        .catch(() => {});
    }, 500);
    return () => { alive = false; clearTimeout(timer); };
  }, [estimateRequest, session?.access_token]);
  const estimate = quote && quote.request === estimateRequest ? quote.data : null;
  const estimatedCredits = estimate?.totalCost ?? null;

  // Only block if credits have loaded and are genuinely insufficient. With
  // Talking presenter the rough word-count estimate overstates the cost, so
  // the review screen (exact total, Generate disabled when short) decides.
  // A Pro ambassador's free model doesn't need credits (the server charges
  // them only if this month's free allowance has run out).
  const freeModelForAmbassador = isFreeVideoModel(videoModel, ambassador);
  // The 4-credit script analysis is charged first, unless this script was
  // already analysed in this tab.
  const analysisPaid = wasAnalysed({ userId: session?.user?.id, body: { script, ratio, content_mode: contentMode, writing_mode: writingMode, scene_count: writtenScenes } });
  const neededCredits = analysisPaid ? estimatedCredits : withAnalysisFee(estimatedCredits);
  const insufficientCredits = mode === "ai" && !isAutoModel && !usePresenter && !freeModelForAmbassador && credits !== null && neededCredits !== null && neededCredits > credits;
  const costLines = createCost({ mode, isAuto: isAutoModel, hasScript: !!script.trim(), sceneCredits: estimatedCredits, approximate: !!estimate?.approximate, upTo: !!estimate?.upTo, referenceScenes: estimate?.referenceScenes || 0 });

  const canGenerate = useMemo(() => {
    if (!script.trim()) return false;
    if (loading) return false;
    if (insufficientCredits) return false;
    return true;
  }, [script, loading, insufficientCredits]);

  // Conditional returns come after all hooks
  if (sessionLoading) return null;
  if (!session) return <Navigate to="/login" />;

  async function handleGenerate() {
    if (!script.trim()) return;

    if (insufficientCredits) {
      setShowUpgradeModal(true);
      return;
    }

    setLoading(true);
    setError("");
    setProgressStep("Preparing script");
    setProgressPercent(0);

    try {
      let scenes;

      if (mode === "standard") {
        const orientation = ratio === "9:16" ? "portrait" : "landscape";
        const effectiveTheme = selectedTemplate ? selectedTemplate.id : theme;
        scenes = await generateStoryboardFromScript({
          script,
          theme: effectiveTheme,
          brand,
          orientation,
          promptPrefix: selectedTemplate?.promptPrefix || null,
          token: session?.access_token,
          userId: session?.user?.id,
          writingMode,
          sceneCount: writtenScenes,
          onCapped: (max) => window.confirm(`This reel is capped at ${max} scenes. Generate it?`),
          onProgress: ({ step, percent }) => {
            setProgressStep(step || "Generating storyboard");
            setProgressPercent(typeof percent === "number" ? percent : 0);
          }
        });
        if (!scenes) {
          setProgressStep("");
          return;
        }
      } else {
        setProgressStep("Starting AI video generation...");
        setProgressPercent(10);
        const token = session?.access_token;

        // 1. Fetch available voices
        const voicesRes = await fetch("/api/tts/voices?provider=elevenlabs", {
          headers: { Authorization: `Bearer ${token}` }
        });
        const voicesData = voicesRes.ok ? await voicesRes.json() : { voices: [] };
        const voices = voicesData.voices || [];

        // 2. Analyse script for style + speakers
        setProgressStep("Analysing script...");
        setProgressPercent(8);
        const analyseBody = { script, voices, ratio, content_mode: contentMode, writing_mode: writingMode, scene_count: writtenScenes };
        const analysis = await analyseWithCache({
          userId: session?.user?.id,
          body: analyseBody,
          fetchAnalysis: async () => {
            const analyseRes = await fetch("/api/analyse", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
              body: JSON.stringify(analyseBody),
            });
            return analyseRes.ok ? analyseRes.json() : null;
          },
        });

        const effectiveTheme = selectedTemplate
          ? `${selectedTemplate.id} ${selectedTemplate.promptPrefix}`
          : theme;
        let klingBody = { prompt: script, theme: effectiveTheme, analysis, aspect_ratio: ratio, model: videoModel, brand_id: brand || null, content_mode: contentMode };
        if (effectiveResolution) klingBody.resolution = effectiveResolution;
        if (characterLock) klingBody.character_lock = true;
        klingBody.start_frame_model = startFrameModel;
        if (showMotionRef && motionRefUrl.trim()) klingBody.motion_ref_url = motionRefUrl.trim();

        // Auto model review: POST /api/kling/preview-auto-model prices the same
        // plan the pipeline will charge, again after each model override. The
        // pipeline is sent the reviewed total and never charges more than it.
        if (videoModel === "auto" && analysis?.scenes?.length) {
          setProgressStep("Reviewing auto-picked models...");
          const cappedAt = analysis.capped_at;
          let overrides = {};
          const first = await fetchAutoPreview(fetch, token, klingBody, overrides);
          const decision = await new Promise((resolve) => {
            let latest = 0;
            autoReviewRef.current = {
              resolve,
              override: async (sceneIndex, modelId) => {
                overrides = { ...overrides, [sceneIndex]: modelId };
                const mine = ++latest;
                setAutoModelPreview((prev) => ({ ...prev, overrides, loading: true, error: "" }));
                try {
                  const next = await fetchAutoPreview(fetch, token, klingBody, overrides);
                  if (mine === latest) setAutoModelPreview({ ...next, cappedAt, overrides, loading: false, error: "" });
                } catch (err) {
                  if (mine === latest) setAutoModelPreview((prev) => ({ ...prev, loading: false, error: err.message }));
                }
              },
            };
            setAutoModelPreview({ ...first, cappedAt, overrides, loading: false, error: "" });
          });
          setAutoModelPreview(null);
          autoReviewRef.current = null;
          if (!decision.confirmed) {
            setLoading(false);
            setProgressStep("");
            return;
          }
          klingBody = autoSubmitBody(klingBody, decision);
        }

        // Without a review screen, ask first when the price differs from the
        // one shown, a Veo scene will be 8s, scenes run long, or the reel was
        // capped. Priced by the same plan the pipeline charges (/review-pipeline).
        if (videoModel !== "auto" && !usePresenter && analysis?.scenes?.length) {
          setProgressStep("Working out the cost...");
          const r = await fetch("/api/kling/review-pipeline", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify(klingBody),
          });
          const review = await r.json().catch(() => null);
          if (!r.ok || !Number.isFinite(review?.totalCost)) {
            throw new Error(review?.error || "Couldn't work out this reel's cost. Please try again.");
          }
          const total = review.totalCost;
          const question = reviewConfirmText({
            total, estimatedCredits, cappedAt: analysis.capped_at,
            longestSeconds: Math.max(0, ...analysis.scenes.map(s => Number(s.duration_estimate) || 0)),
            longLimit: LONG_SCENE_SECONDS,
            referenceScenes: (review.scenes || []).filter((s) => s.referenceSeconds).length,
            modelLabel: selectedModelOption.label,
          });
          if (question && !window.confirm(question)) {
            setLoading(false);
            setProgressStep("");
            return;
          }
          // A motion reference's billed seconds aren't in the review total.
          if (!klingBody.motion_ref_url) klingBody.expected_total = total;
        }

        // Talking presenter review: POST /api/kling/review-pipeline prices
        // the exact plan the pipeline will charge (and makes the presenter
        // voiceovers, reusing any already made for the same text and voice).
        // Each per-scene switch asks again. The pipeline is sent the reviewed
        // total and never charges more than it.
        if (usePresenter && analysis?.scenes?.length) {
          klingBody.talking_presenter = { enabled: true, resolution: presenterResolution };
          let videoModelScenes = [];
          const fetchReview = async () => {
            const r = await fetch("/api/kling/review-pipeline", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
              body: JSON.stringify({ ...klingBody, video_model_scenes: videoModelScenes }),
            });
            const d = await r.json().catch(() => null);
            if (!r.ok || !d?.scenes) throw new Error(d?.error || "Couldn't work out this reel's cost — please try again.");
            return d;
          };
          setProgressStep("Preparing voiceovers and working out the cost...");
          const first = await fetchReview();
          const decision = await new Promise((resolve) => {
            presenterReviewRef.current = {
              resolve,
              toggle: async (sceneIndex, useVideo) => {
                videoModelScenes = useVideo ? [...new Set([...videoModelScenes, sceneIndex])] : videoModelScenes.filter((i) => i !== sceneIndex);
                setPresenterReview((prev) => ({ ...prev, loading: true }));
                try {
                  setPresenterReview({ data: await fetchReview(), loading: false, cappedAt: analysis.capped_at });
                } catch (err) {
                  setPresenterReview((prev) => ({ ...prev, loading: false }));
                  setError(err.message);
                }
              },
            };
            setPresenterReview({ data: first, loading: false, cappedAt: analysis.capped_at });
          });
          setPresenterReview(null);
          presenterReviewRef.current = null;
          if (!decision.confirmed) {
            setLoading(false);
            setProgressStep("");
            return;
          }
          klingBody.video_model_scenes = videoModelScenes;
          klingBody.expected_total = decision.totalCost;
        }

        const res = await fetch("/api/kling/", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify(klingBody)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(creditErrorMessage(res.status, data) || data?.error || `Pipeline failed (${res.status}): ${JSON.stringify(data)}`);
        const { jobs, pipelineId: pid } = data;
        setPipelineId(pid ?? null);
        if (!jobs?.length) throw new Error("No scenes started");
        setProgressStep("Generating AI videos... this may take 2-3 minutes");
        setProgressPercent(20);
        const results = new Array(jobs.length).fill(null);
        const pending = new Set(jobs.map((_, i) => i));
        const startTime = Date.now();
        // 20 min ceiling, matching EditorV2.jsx's regenerateScene poll. Backend
        // falPoll alone allows up to 10 min for Kling generation (routes/kling.js),
        // plus up to 5 min more for an optional Sync.so lip-sync pass
        // (lib/syncLipSync.js maxWaitMs), plus download/thumbnail/ffmpeg overhead.
        // The previous 10-minute cap only covered the Kling-generation ceiling and
        // left no room for lip-sync, so scenes with a voiceover could silently
        // time out on the client while still completing normally server-side.
        const POLL_DEADLINE_MS = 1200000;
        // Above the observed field median (~216s) for a same-model scene with no
        // lip-sync -- once we're past this, the remaining scenes are plausibly in
        // (or waiting on) the slower lip-sync path, so say so instead of leaving
        // the progress text looking stuck.
        const SLOW_SCENE_WARNING_MS = 180000;
        while (pending.size > 0 && Date.now() - startTime < POLL_DEADLINE_MS) {
          await new Promise(r => setTimeout(r, 5000));
          const elapsed = Date.now() - startTime;
          setProgressPercent(Math.min(90, 20 + Math.round(((jobs.length - pending.size) / jobs.length) * 70)));
          setProgressStep(
            elapsed > SLOW_SCENE_WARNING_MS
              ? `Generating AI videos... ${jobs.length - pending.size}/${jobs.length} scenes ready (some scenes are taking longer than usual — still working)`
              : `Generating AI videos... ${jobs.length - pending.size}/${jobs.length} scenes ready`
          );
          await Promise.all([...pending].map(async (i) => {
            const job = jobs[i];
            let d;
            try {
              const { data: { session: pollSession } } = await supabase.auth.getSession();
              const pollToken = pollSession?.access_token || token;
              // Talking presenter scenes run as their own jobs.
              const statusPath = job.kind === "presenter" ? `/api/presenter/status/${job.jobId}` : `/api/kling/status/${job.jobId}`;
              const r = await fetch(statusPath, { headers: pollToken ? { Authorization: `Bearer ${pollToken}` } : {} });
              d = await r.json();
            } catch (pollErr) {
              // Transient failure for this one scene (offline, DNS, a gateway
              // error page instead of JSON) -- the job itself is unaffected
              // server-side. Leave it in `pending` and retry next tick instead
              // of letting it reject this Promise.all and kill tracking for
              // every other scene still polling this tick too.
              console.warn("[Create] pipeline poll transient failure for scene", i, pollErr);
              return;
            }
            if (d.status === "completed" && d.videoUrl) {
              // duration: real ffprobed length of the delivered clip
              // (routes/kling.js's pollAndStore, same fix pattern as
              // EditorV2.jsx's regenerateScene probe) -- previously this
              // field was never set here at all, so every bulk-generated
              // scene fell through to normalizeGeneratedScene's flat `|| 5`
              // fallback regardless of the real clip's actual length. That
              // mismatch is what fed importFromScenes' `rawDur` for any
              // narrated scene, causing render.js's addVoiceover() to
              // freeze-pad a gap that should never have existed (confirmed
              // live 2026-09-16: 0.0 frame-diff, ~9.3s). Falls back to
              // undefined (not a guessed number) when the probe failed
              // server-side, same "don't corrupt with a bad value" rule
              // regenerateScene's own probe follows.
              const durationChanges = d.deliveredDuration ? { duration: d.deliveredDuration } : {};
              // durationShortfall: even with the real request now informed
              // by the scene's own narration length (routes/kling.js's
              // duration_estimate threading), a model still won't always
              // hit its target exactly. When the REAL delivered clip comes
              // back meaningfully short of what the scene's narration
              // actually needs, render.js's addVoiceover() will still
              // freeze-pad the gap to protect the narration -- correct
              // behavior, but it should never happen silently. Flag it
              // instead so EditorV2 can surface a visible warning. Relative
              // (<=75% of expected) + absolute (>1s gap) thresholds together
              // avoid flagging trivial rounding differences on an otherwise
              // fine generation.
              const expectedDuration = analysis?.scenes?.[i]?.duration_estimate;
              const shortfall = d.deliveredDuration && Number.isFinite(expectedDuration) && expectedDuration > 0
                && d.deliveredDuration <= expectedDuration * 0.75
                && (expectedDuration - d.deliveredDuration) > 1;
              const shortfallChanges = shortfall
                ? { durationShortfall: true, durationShortfallExpected: expectedDuration, durationShortfallDelivered: d.deliveredDuration }
                : {};
              // A presenter scene's video carries its voice (lipSynced), and
              // its length is the voiceover's, so no shortfall check applies.
              results[i] = job.kind === "presenter"
                ? { id: i+1, narration: job.narration, action: job.visual_direction || job.visual_prompt || job.narration, mediaUrl: d.videoUrl, thumbnail: d.thumbnailUrl || null, mediaType: "video", isAiGenerated: true, aiMediaUrl: d.videoUrl, generatedAt: new Date().toISOString(), mode: "ai", lipSynced: true, ...durationChanges, ...jobVoiceover(job) }
                : { id: i+1, narration: job.narration, action: job.visual_direction || job.visual_prompt || job.narration, mediaUrl: d.videoUrl, thumbnail: d.thumbnailUrl || null, mediaType: "video", isAiGenerated: true, aiMediaUrl: d.videoUrl, generatedAt: new Date().toISOString(), mode: "ai", needsBleedFade: !!d.needsBleedFade, ...durationChanges, ...shortfallChanges, ...jobVoiceover(job) };
              pending.delete(i);
            } else if (d.status === "failed") {
              results[i] = { id: i+1, narration: job.narration, action: job.visual_direction || job.visual_prompt || job.narration, mediaType: "video", isAiGenerated: true, mode: "ai", ...jobVoiceover(job) };
              pending.delete(i);
            }
          }));
        }
        // Anything still pending at the deadline is very likely still running
        // server-side (pollAndStore has its own, longer-lived ceiling and never
        // learns the client gave up) -- keep it in the storyboard as a resumable
        // placeholder rather than silently dropping it via .filter(Boolean),
        // which made it look like that scene was never generated at all.
        for (const i of pending) {
          const job = jobs[i];
          // presenterJobId (not jobId) for a presenter scene: the editor's
          // reconcilePendingScenes polls /api/presenter/status for those.
          results[i] = { id: i+1, narration: job.narration, action: job.visual_direction || job.visual_prompt || job.narration, mediaType: "video", isAiGenerated: true, mode: "ai", generationPending: true, ...(job.kind === "presenter" ? { presenterJobId: job.jobId } : { jobId: job.jobId }), ...jobVoiceover(job) };
        }
        scenes = results.filter(Boolean);
      }

      if (!Array.isArray(scenes) || !scenes.length) {
        throw new Error("No scenes generated.");
      }

      if (mode === "ai") refreshCredits();

      // Convert template colorGrade from CSS multiplier scale (1.0=neutral) to editor 0-100 scale (50=neutral)
      const tplColorGrade = selectedTemplate?.colorGrade ? {
        brightness: Math.round(selectedTemplate.colorGrade.brightness * 50),
        contrast:   Math.round(selectedTemplate.colorGrade.contrast   * 50),
        saturation: Math.round(selectedTemplate.colorGrade.saturation * 50),
      } : {};
      // Map template captionStyle keys to the scene field names EditorV2 expects
      const tplCaption = selectedTemplate?.captionStyle ? {
        caption_font:     selectedTemplate.captionStyle.fontFamily,
        caption_size:     selectedTemplate.captionStyle.fontSize,
        caption_color:    selectedTemplate.captionStyle.color,
        caption_bg_color: selectedTemplate.captionStyle.background,
        caption_position: selectedTemplate.captionStyle.position,
      } : {};
      const normalizedScenes = scenes.map((scene, i) => ({
        ...normalizeGeneratedScene(scene, i),
        ...DEFAULT_VOICE,
        ...(selectedTemplate ? { transitionToNext: selectedTemplate.transitionStyle } : {}),
        ...tplColorGrade,
        ...tplCaption,
      }));

      const snapshot = {
        title: await (async () => {
          const firstPrompt = scenes[0]?.narration || scenes[0]?.action || scenes[0]?.visual_prompt || "";
          if (!firstPrompt.trim()) {
            console.warn("[Create/autoTitle] no narration/action/visual_prompt on scenes[0] -- falling back to Untitled Reel", scenes[0]);
            return "Untitled Reel";
          }
          const generated = await generateReelTitle(firstPrompt, "[Create/autoTitle]");
          return generated || "Untitled Reel";
        })(),
        ratio,
        pipelineId: pipelineId || null,
        scenes: normalizedScenes,
        activeScene: normalizedScenes[0]?.id ?? 1,
        activeMenu: "storyboard",
        visualsTab: "stock",
        audioTab: "stock",
        voiceoverVolume: 100,
        musicVolume: 60,
        globalMusicUrl: "",
        template: selectedTemplate || null,
        theme: selectedTheme || null,
        savedAt: new Date().toISOString()
      };

      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(snapshot));
      if (isMobileDevice() && snapshot.pipelineId) {
        navigate(`/preview/${snapshot.pipelineId}`);
      } else {
        navigate(`/editor-v2`);
      }
    } catch (err) {
      setError(err?.message || "Failed to generate storyboard.");
      setProgressStep("Failed");
    } finally {
      setLoading(false);
    }
  }

  const displayCredits = credits === null ? "..." : credits;

  // Layout (1440x900 first): script box, then the Generate bar -- a summary
  // of every chosen option plus the Estimator, pinned under the script -- in
  // the centre; settings in short collapsible sections in a right-hand rail.
  // Layout only: every control below is the same state and handler as
  // before. Clicking a summary chip opens the section that sets it.
  const openSection = (id) => setOpenSections((prev) => ({ ...prev, [id]: true }));
  const toggleSection = (id) => setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  const selectStyle = {
    width: "100%", padding: "9px 12px", borderRadius: 10,
    border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-bg-2)",
    color: "var(--onyx-text)", marginBottom: 12, maxWidth: "100%", boxSizing: "border-box", fontSize: 13,
  };
  const fieldLabel = { display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13 };
  const activeChips = STYLE_CHIPS.filter((chip) => script.includes(chip.modifier));
  const themeLabel = THEMES.find((t) => t.value === theme)?.label || theme;
  const startFrameLabel = START_FRAME_OPTIONS.find((o) => o.id === startFrameModel)?.label || startFrameModel;
  const summaryItems = [
    { id: "mode", label: mode === "ai" ? "AI Video" : "Standard Storyboard", section: "setup" },
    mode === "ai" && { id: "theme", label: themeLabel, section: "setup" },
    mode === "ai" && { id: "content", label: contentMode === "marketing" ? "Marketing" : "Cinematic content", section: "setup" },
    { id: "ratio", label: ratio, section: "format" },
    mode === "ai" && { id: "model", label: selectedModelOption.label, section: "video" },
    mode === "ai" && characterLock && { id: "lock", label: "Character Lock", section: "characters" },
    mode === "ai" && startFrameEligibleModel && { id: "frames", label: `Start frames: ${startFrameLabel}`, section: "characters" },
    mode === "ai" && usePresenter && { id: "presenter", label: `🎙 Talking presenter ${presenterResolution === "480P" ? "480p" : "768p"}`, section: "characters" },
    showMotionRef && motionRefUrl.trim() && { id: "motion", label: "Motion reference", section: "advanced" },
    ...activeChips.map((chip) => ({ id: `chip-${chip.id}`, label: chip.label, section: "advanced" })),
  ].filter(Boolean);
  const sectionSummaries = {
    setup: [mode === "ai" ? "AI Video" : "Standard", mode === "ai" && themeLabel].filter(Boolean).join(" · "),
    format: ratio,
    video: selectedModelOption.label,
    characters: [characterLock ? "Lock on" : "Lock off", startFrameEligibleModel && startFrameLabel, usePresenter && "Presenter on"].filter(Boolean).join(" · "),
    advanced: [showMotionRef && motionRefUrl.trim() && "Motion ref", activeChips.length ? `${activeChips.length} prompt chip${activeChips.length > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ") || "None",
  };

  return (
    <div style={{ minHeight: "100vh", background: "var(--onyx-bg)", color: "var(--onyx-text)", padding: isMobile ? "16px" : "24px 24px 40px", maxWidth: "100vw", overflowX: "hidden", boxSizing: "border-box" }}>
      <div style={{ maxWidth: 1280, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
          <div>
            <Link to="/dashboard" style={{ color: "#00d2ff" }}>
              ← Back to Projects
            </Link>

            <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "4px 0 4px" }}>
              <h1 className="page-title" style={{ margin: 0 }}>Create Reel</h1>
              <HelpTooltip topic="create" />
            </div>

            <p style={{ opacity: 0.8, margin: 0, fontSize: 14 }}>
              Paste a script or story idea, configure settings, and generate your storyboard.
            </p>
          </div>

        {/* Other creation tools */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/video-to-reel" style={{
            display: 'flex', alignItems: 'center', gap: 10, padding: '12px 18px',
            borderRadius: 12, border: '1px solid rgba(77,208,255,0.4)',
            background: 'rgba(77,208,255,0.08)', textDecoration: 'none',
            color: '#7de0ff', fontWeight: 600, fontSize: 14,
          }}>
            <div>
              <div>Video to Reel</div>
              <div style={{ fontSize: 11, color: 'var(--onyx-text-faint)', fontWeight: 400 }}>Upload clips → edit in timeline</div>
            </div>
          </Link>
          <Link to="/url-to-video" style={{
            display: 'flex', alignItems: 'center', gap: 10, padding: '12px 18px',
            borderRadius: 12, border: '1px solid rgba(59,130,246,0.3)',
            background: 'rgba(59,130,246,0.06)', textDecoration: 'none',
            color: '#93c5fd', fontWeight: 600, fontSize: 14,
          }}>
            <div>
              <div>URL to Video</div>
              <div style={{ fontSize: 11, color: 'var(--onyx-text-faint)', fontWeight: 400 }}>Turn any link into a reel</div>
            </div>
          </Link>
          <Link to="/audio-to-video" style={{
            display: 'flex', alignItems: 'center', gap: 10, padding: '12px 18px',
            borderRadius: 12, border: '1px solid rgba(16,185,129,0.3)',
            background: 'rgba(16,185,129,0.06)', textDecoration: 'none',
            color: '#6ee7b7', fontWeight: 600, fontSize: 14,
          }}>
            <div>
              <div>Audio to Video</div>
              <div style={{ fontSize: 11, color: 'var(--onyx-text-faint)', fontWeight: 400 }}>Podcast / voiceover → reel</div>
            </div>
          </Link>
          {features.reshoot && <Link to="/reshoot" style={{
            display: 'flex', alignItems: 'center', gap: 10, padding: '12px 18px',
            borderRadius: 12, border: '1px solid rgba(236,72,153,0.3)',
            background: 'rgba(236,72,153,0.06)', textDecoration: 'none',
            color: '#f9a8d4', fontWeight: 600, fontSize: 14,
          }}>
            <div>
              <div>Reshoot</div>
              <div style={{ fontSize: 11, color: 'var(--onyx-text-faint)', fontWeight: 400 }}>Edit an existing clip with a prompt</div>
            </div>
          </Link>}
        </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8 }}>
          {[
            { id: "storyboard", label: "Storyboard" },
            // Quick Create generates AI video -- not for Limited ambassadors.
            ...(features.aiVideo ? [{ id: "quick", label: "Quick Create" }] : []),
            ...(stick ? [{ id: "stick", label: "Stick man" }] : []),
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setPageMode(t.id)}
              style={{
                padding: "8px 16px", borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: "pointer",
                border: pageMode === t.id ? "1px solid var(--onyx-cyan)" : "1px solid var(--onyx-hairline-strong)",
                background: pageMode === t.id ? "rgba(77,208,255,0.12)" : "transparent",
                color: pageMode === t.id ? "var(--onyx-cyan)" : "var(--onyx-text-dim)",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div
          style={{
            padding: "7px 12px",
            borderRadius: 8,
            background: "var(--onyx-bg-2)",
            border: "1px solid var(--onyx-hairline-strong)",
            fontSize: 14,
          }}
        >
          Credits Available:{" "}
          <b style={{ color: insufficientCredits ? "#ff5c5c" : "#00d2ff" }}>
            {displayCredits}
          </b>
        </div>
        </div>

        {pageMode === "stick" && stick && (
          <StoryReelForm config={stick.config} options={stick.options} brandId={brand || null} newReel
            onAdd={(job) => { if (stillHere.current && job.reelId) navigate(`/editor-v2?reelId=${job.reelId}`); }} />
        )}

        {pageMode === "quick" && (
          <QuickCreatePanel
            brand={brand}
            videoModelOptions={videoModelOptions}
            onCreated={(reelId) => navigate(`/editor-v2?reelId=${reelId}`)}
          />
        )}

        {pageMode === "storyboard" && (
        <div style={{
          display: "grid", alignItems: "start",
          gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "minmax(0, 1fr) 360px",
          gridTemplateAreas: isMobile ? '"script" "settings" "generate"' : '"main settings"',
          gap: isMobile ? 16 : 24,
        }}>
          {/* Centre: script + Generate bar. On mobile this wrapper dissolves
              (display: contents) so the settings sit between the two. */}
          <div style={isMobile ? { display: "contents" } : { gridArea: "main", minWidth: 0 }}>
          <div style={{ gridArea: "script", minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
              <label style={{ fontWeight: 600, marginBottom: 4 }}>Script or story idea</label>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 8, flexWrap: "wrap" }}>
            <TemplateSelectorPill value={selectedTemplateId} onChange={handleTemplateChange} />
            <ThemeSelectorPill selectedTheme={selectedTheme} onSelect={setSelectedTheme} />
              <div style={{ marginBottom: 4 }}>
              {micSupported && (
                <button
                  type="button"
                  onClick={micToggle}
                  data-tip="create.dictate"
                  aria-label={micListening ? "Stop recording" : "Dictate script"}
                  style={{
                    display: "flex", alignItems: "center", gap: 6,
                    padding: "6px 12px", borderRadius: 20,
                    border: `1px solid ${micListening ? "#ef4444" : "rgba(255,255,255,0.15)"}`,
                    background: micListening ? "rgba(239,68,68,0.12)" : "var(--onyx-surface)",
                    color: micListening ? "#ef4444" : "var(--onyx-text-dim)",
                    cursor: "pointer", fontSize: 12, fontWeight: 600,
                    transition: "all 0.2s",
                  }}
                >
                  <span style={{
                    display: "inline-block", width: 8, height: 8, borderRadius: "50%",
                    background: micListening ? "#ef4444" : "var(--onyx-text-faint)",
                    animation: micListening ? "pulse 1s infinite" : "none",
                  }} />
                  {micListening ? "Stop" : "Dictate"}
                </button>
              )}
              </div>
              </div>
            </div>
            {micListening && (
              <div style={{ marginBottom: 8, fontSize: 12, color: "#ef4444", display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#ef4444", display: "inline-block", animation: "pulse 1s infinite" }} />
                Listening — speak your script…
              </div>
            )}

            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
              {[["write", "Write it for me"], ["verbatim", "Use my exact words"]].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={writingMode === id}
                  data-tip={`create.writing.${id}`}
                  onClick={() => setWritingChoice({ mode: id, over: defaultWritingMode(script) })}
                  style={{
                    padding: "6px 14px", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer",
                    border: writingMode === id ? "1px solid var(--onyx-cyan)" : "1px solid var(--onyx-hairline-strong)",
                    background: writingMode === id ? "rgba(77,208,255,0.12)" : "transparent",
                    color: writingMode === id ? "var(--onyx-cyan)" : "var(--onyx-text-dim)",
                  }}
                >
                  {label}
                </button>
              ))}
              {writingMode === "write" && (hasMarkers ? (
                <span style={{ fontSize: 12, color: "var(--onyx-text-faint)" }}>Your Scene markers set the length and the words.</span>
              ) : (
                <label style={{ fontSize: 12, color: "var(--onyx-text-dim)", display: "flex", alignItems: "center", gap: 6 }}>
                  Length
                  <select
                    value={writtenScenes}
                    data-tip="create.sceneCount"
                    onChange={(e) => setWrittenScenes(Number(e.target.value))}
                    style={{ ...selectStyle, width: "auto", marginBottom: 0, padding: "5px 8px" }}
                  >
                    {WRITTEN_SCENE_OPTIONS.map((n) => <option key={n} value={n}>{n} scene{n === 1 ? "" : "s"}</option>)}
                  </select>
                </label>
              ))}
            </div>

            <textarea
              value={script}
              onChange={(e) => setScript(e.target.value)}
              placeholder="Paste your script here, or click Dictate to speak it…"
              rows={isMobile ? 10 : 11}
              style={{
                width: "100%",
                borderRadius: 16,
                border: "1px solid var(--onyx-hairline-strong)",
                background: "var(--onyx-bg-2)",
                color: "var(--onyx-text)",
                padding: 18,
                resize: "vertical",
                fontSize: 15,
                lineHeight: 1.6,
                marginBottom: 12,
                boxSizing: "border-box",
              }}
            />
            {/* Only for an idea the AI writes from: in exact-words mode this box is read aloud. */}
            {mode === "ai" && writingMode === "write" && !hasMarkers && <PromptHelper value={script} onChange={setScript} />}
            {/* "3 hooks": three alternative opening lines. Picking one replaces only the first line/sentence. */}
            <div style={{ display: "flex", justifyContent: isMobile ? "stretch" : "flex-start", marginBottom: 12 }}>
              <button
                type="button"
                onClick={() => setHooksOpen(true)}
                disabled={script.trim().length < 15}
                style={{ minHeight: 48, width: isMobile ? "100%" : "auto", padding: "0 18px", borderRadius: 12, fontSize: 15, fontWeight: 700, cursor: script.trim().length < 15 ? "not-allowed" : "pointer", opacity: script.trim().length < 15 ? 0.5 : 1, border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-surface)", color: "var(--onyx-text)" }}
              >
                ✨ 3 hooks for my opening line
              </button>
            </div>
            <HookPicker
              open={hooksOpen}
              onClose={() => setHooksOpen(false)}
              script={splitOpening(script).opening}
              context={script.slice(splitOpening(script).end).trim()}
              mode="opening"
              replacing={splitOpening(script).opening}
              onPick={(text) => setScript(applyOpening(script, text))}
            />
          </div>

          {/* Generate bar: pinned to the bottom of the screen on desktop
              while the script is long enough to scroll. */}
          <div style={{
            gridArea: "generate", minWidth: 0,
            ...(isMobile ? {} : { position: "sticky", bottom: 0, zIndex: 2, paddingBottom: 12, background: "var(--onyx-bg)" }),
          }}>
          <div style={{
            display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "minmax(0, 1fr) 340px", gap: 14,
            padding: 14, borderRadius: 14, background: "var(--onyx-bg-2)", border: "1px solid var(--onyx-hairline-strong)",
          }}>
          <div style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.4, textTransform: "uppercase", color: "var(--onyx-text-faint)", marginBottom: 6 }}>Your settings</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
              {summaryItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openSection(item.section)}
                  title="Change in settings"
                  style={{
                    padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer",
                    border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-surface)", color: "var(--onyx-text-dim)",
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div style={{ marginTop: "auto" }}>
            {error ? (
              <div style={{ color: "#ff5c5c", marginBottom: 12 }}>{error}</div>
            ) : null}

            {loading ? (
              <div
                style={{
                  marginBottom: 20,
                  padding: 16,
                  borderRadius: 12,
                  background: "var(--onyx-bg-2)",
                  border: "1px solid rgba(255,255,255,0.08)"
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: 8 }}>{progressStep}</div>
                <div
                  style={{
                    width: "100%",
                    height: 10,
                    borderRadius: 999,
                    background: "rgba(255,255,255,0.08)",
                    overflow: "hidden"
                  }}
                >
                  <div
                    style={{
                      width: `${progressPercent}%`,
                      height: "100%",
                      background: "linear-gradient(90deg, #00d2ff, #3b82f6)"
                    }}
                  />
                </div>
                <div style={{ color: "var(--onyx-text-dim)", opacity: 1, marginTop: 8 }}>{progressPercent}%</div>
                {mode === "ai" && loading && (
                  <div style={{fontSize:12,opacity:0.6,marginTop:8,lineHeight:1.6}}>
                    AI video generation takes 2–4 minutes per scene. Please keep this tab open. Your reel will open automatically when ready.
                  </div>
                )}
              </div>
            ) : null}

            <TipWrap tip="create.generate" wrapperStyle={{ display: "block", width: "100%" }}>
              <button
                onClick={handleGenerate}
                disabled={!canGenerate}
                className="btn-teal"
                style={{ width: "100%" }}
              >
                {loading ? "Generating..." : "Generate Reel"}
              </button>
            </TipWrap>
            </div>
          </div>

            <div
              style={{
                padding: 12,
                borderRadius: 12,
                background: "var(--onyx-bg)",
                border: "1px solid var(--onyx-hairline-strong)",
                fontSize: 13,
                lineHeight: 1.45,
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: 10, color: "var(--onyx-text)" }}>Estimator</div>
              <div style={{ color: "var(--onyx-text-faint)" }}>Words: {wordCount}</div>
              <div style={{ color: "var(--onyx-text-faint)" }}>Scenes: {estimatedScenes}{estimate?.cappedAt ? ` (capped at ${estimate.cappedAt} scenes)` : ""}</div>
              {freeModelForAmbassador && mode === "ai" && <div style={{ color: "var(--onyx-text-faint)" }}>{FREE_FOR_YOU} (within your monthly allowance)</div>}
              {estimate?.presenterScenes > 0 && (
                <div style={{ color: "var(--onyx-text-faint)" }}>
                  {estimate.presenterScenes} Talking presenter scene{estimate.presenterScenes === 1 ? "" : "s"}, priced from the word count
                </div>
              )}
              <div style={{ color: insufficientCredits ? "#ff5c5c" : "var(--onyx-text)" }}>{costLines.headline}</div>
              {costLines.detail && <div style={{ color: "var(--onyx-text-faint)", fontSize: 12 }}>{costLines.detail}</div>}
            </div>
          </div>
          </div>
          </div>

          {/* Settings rail */}
          <div style={{
            gridArea: "settings", minWidth: 0,
            ...(isMobile ? {} : { position: "sticky", top: 16, maxHeight: "calc(100vh - 32px)", overflowY: "auto" }),
            display: "flex", flexDirection: "column", gap: 8,
          }}>
            <SettingsSection id="setup" title="Setup" summary={sectionSummaries.setup} open={openSections.setup} onToggle={toggleSection}>
            <label style={fieldLabel}>Generation mode</label>

            <select
              value={mode}
              data-tip="create.mode"
              onChange={(e) => setMode(e.target.value)}
              style={selectStyle}
            >
              <option value="standard">Standard Storyboard</option>
              {features.aiVideo && <option value="ai">AI Video</option>}
            </select>

            <label style={fieldLabel}>Brand</label>

            <div style={{ marginBottom: mode === "ai" ? 12 : 0 }}>
            <BrandSelector value={brand} onChange={(id) => setBrand(id)} style={{ fontSize: 13 }} />
            </div>

            {mode === "ai" && (
            <>
            <label style={fieldLabel}>Visual theme</label>

            <select
              value={theme}
              data-tip="create.theme"
              onChange={(e) => setTheme(e.target.value)}
              style={selectStyle}
            >
              {THEMES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>

            <label style={fieldLabel}>Content mode</label>

            <select
              value={contentMode}
              onChange={(e) => setContentMode(e.target.value)}
              style={{ ...selectStyle, marginBottom: 6 }}
            >
              <option value="cinematic">Cinematic — dramatic, story-driven visuals</option>
              {/* Re-enabled 2026-08-13: live QA pass (real pipeline, Nathan's real
                  account/brand, zero errors) reviewed and approved. */}
              <option value="marketing">Marketing — polished, commercial ad-style visuals</option>
              {/* Animated/kids mode still hidden, same reason Marketing was: shipped
                  without a live output-quality test. Re-enable only after that test passes. */}
              {/* <option value="animated">Kids / Animated — bright, colorful, family-friendly visuals</option> */}
            </select>
            <div style={{ fontSize: 11, color: "var(--onyx-text-faint)" }}>
              Slower, story-paced scene count and dramatic camera direction, tuned for narrative content.
            </div>
            </>
            )}
            </SettingsSection>

            <SettingsSection id="format" title="Format" summary={sectionSummaries.format} open={openSections.format} onToggle={toggleSection}>
            <label style={fieldLabel}>Aspect ratio</label>

            <select
              value={ratio}
              data-tip="create.ratio"
              onChange={(e) => setRatio(e.target.value)}
              style={{ ...selectStyle, marginBottom: 0 }}
            >
              {ratioOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            </SettingsSection>

            {mode === "ai" && (
            <SettingsSection id="video" title="Video" summary={sectionSummaries.video} open={openSections.video} onToggle={toggleSection}>
                {/* Model selector */}
                <div style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: 14, marginBottom: 6 }}>
                    Video model
                    {isAutoModel && <HelpTooltip topic="autoRouting" />}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {pickerOptions.map(opt => (
                      <label key={opt.id} style={{
                        display: "flex", alignItems: "flex-start", gap: 10,
                        cursor: opt.disabled ? "not-allowed" : "pointer",
                        padding: "9px 12px", borderRadius: 10,
                        background: "var(--onyx-bg-2)",
                        border: `1px solid ${videoModel === opt.id ? "rgba(0,210,255,0.5)" : "rgba(255,255,255,0.08)"}`,
                        opacity: opt.disabled ? 0.45 : 1,
                      }}>
                        <input
                          type="radio"
                          name="videoModel"
                          value={opt.id}
                          checked={videoModel === opt.id}
                          disabled={opt.disabled}
                          onChange={() => setVideoModel(opt.id)}
                          style={{ accentColor: "#00d2ff", cursor: opt.disabled ? "not-allowed" : "pointer", marginTop: 2, flexShrink: 0 }}
                        />
                        {/* Was a single nowrap row (name + description + credits label) --
                            Wan 2.7's combined text ("Native audio, 1080p-capable (Alibaba)" +
                            its unusually long credits range) overlapped in this 320px sidebar
                            at 1440px width (backlog item since the 2026-08-16 tutorial pipeline
                            test). Credits label now on its own wrapping line instead of forced
                            nowrap sharing the row with the description. */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div>
                            <span style={{ fontWeight: 600, fontSize: 13 }}>{opt.label}</span>
                            <span style={{ fontSize: 12, opacity: 0.55, marginLeft: 6 }}>{opt.description}</span>
                          </div>
                          {!opt.disabled && (
                            <div style={{
                              fontSize: 11, fontWeight: 700, marginTop: 2,
                              color: videoModel === opt.id ? "#00d2ff" : "rgba(255,255,255,0.4)",
                            }}>{isFreeVideoModel(opt.id, ambassador)
                              ? `${FREE_FOR_YOU} · normally ${opt.creditsLabel || `${opt.credits} cr/scene`}`
                              : (opt.creditsLabel || `${opt.credits} cr/scene`)}</div>
                          )}
                        </div>
                      </label>
                    ))}
                  </div>
                  {resolutionOptions && (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12, opacity: 0.7 }}>Resolution:</span>
                      {resolutionOptions.values.map(v => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setVideoResolution(v)}
                          style={{
                            padding: "4px 10px", borderRadius: 8, fontSize: 12, cursor: "pointer",
                            background: effectiveResolution === v ? "rgba(0,210,255,0.15)" : "var(--onyx-bg-2)",
                            border: `1px solid ${effectiveResolution === v ? "rgba(0,210,255,0.5)" : "rgba(255,255,255,0.08)"}`,
                            color: "var(--onyx-text)",
                          }}
                        >{v}</button>
                      ))}
                      {sceneCreditsAt10s != null && (
                        <span style={{ fontSize: 11, opacity: 0.55 }}>{sceneCreditsAt10s} credits per 10s scene</span>
                      )}
                    </div>
                  )}
                </div>
            </SettingsSection>
            )}

            {mode === "ai" && (
            <SettingsSection id="characters" title="Characters" summary={sectionSummaries.characters} open={openSections.characters} onToggle={toggleSection}>
                {/* Character Lock */}
                <label style={{
                  display: "flex", alignItems: "center", gap: 10, cursor: "pointer",
                  padding: "10px 14px", borderRadius: 10,
                  background: "var(--onyx-bg-2)", border: `1px solid ${characterLock ? "rgba(0,210,255,0.4)" : "rgba(255,255,255,0.08)"}`,
                  marginBottom: 10,
                }}>
                  <input
                    type="checkbox"
                    checked={characterLock}
                    data-tip="create.characterLock"
                    onChange={(e) => setCharacterLock(e.target.checked)}
                    style={{ width: 16, height: 16, accentColor: "#00d2ff", cursor: "pointer" }}
                  />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>Character Lock</div>
                    <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>
                      Extracts a reference frame from scene 1 and pins the character across all scenes
                    </div>
                  </div>
                </label>

                {/* Scene start frames -- Kling 3 Pro (or Auto, which can pick
                    it): each scene tagging a Character consistency character
                    opens on a generated still of them in that scene's
                    setting. With Character Lock on, scenes 2+ continue from
                    the previous scene instead. */}
                {startFrameEligibleModel && (
                  <div style={{
                    padding: "10px 14px", borderRadius: 10, marginBottom: 10,
                    background: "var(--onyx-bg-2)", border: "1px solid rgba(255,255,255,0.08)",
                  }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>Start frames</div>
                    <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2, marginBottom: 8 }}>
                      Scenes that tag a character (Character consistency) open on a still of them in that scene's setting.
                      {characterLock ? " With Character Lock on, only scene 1 gets one — later scenes continue from the previous scene." : ""}
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {START_FRAME_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setStartFrameModel(opt.id)}
                          style={{
                            padding: "6px 12px", borderRadius: 8, fontSize: 12, cursor: "pointer",
                            background: startFrameModel === opt.id ? "rgba(0,210,255,0.15)" : "var(--onyx-bg)",
                            border: `1px solid ${startFrameModel === opt.id ? "rgba(0,210,255,0.5)" : "rgba(255,255,255,0.12)"}`,
                            color: startFrameModel === opt.id ? "#00d2ff" : "var(--onyx-text)",
                          }}
                        >
                          {opt.label} · {opt.credits} cr per scene
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Talking presenter: single-character speaking scenes become
                    that character talking to camera, lip-synced (backend
                    routes/presenter.js). The review step shows each scene's
                    mode and exact cost, with a per-scene switch back to the
                    video model, before anything is charged. */}
                {mode === "ai" && features.presenter && (
                  <div style={{
                    padding: "10px 14px", borderRadius: 10, marginBottom: 10,
                    background: "var(--onyx-bg-2)", border: `1px solid ${usePresenter ? "rgba(0,210,255,0.4)" : "rgba(255,255,255,0.08)"}`,
                    opacity: presenterAvailable ? 1 : 0.5,
                  }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: presenterAvailable ? "pointer" : "not-allowed" }}>
                      <input
                        type="checkbox"
                        checked={usePresenter}
                        disabled={!presenterAvailable}
                        onChange={(e) => setTalkingPresenter(e.target.checked)}
                        style={{ width: 16, height: 16, accentColor: "#00d2ff", cursor: "inherit" }}
                      />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>🎙 Talking presenter for single-character scenes</div>
                        <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>
                          {presenterAvailable
                            ? "A scene that tags one character with photos and a linked voice becomes that character speaking to camera, lip-synced — much cheaper than a video model plus lip-sync. You'll see every scene's mode and exact cost before anything is charged."
                            : "Not available with Auto model routing yet — pick a specific model to use it."}
                        </div>
                      </div>
                    </label>
                    {usePresenter && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8, paddingLeft: 26 }}>
                        {[{ id: "768P", label: "768p", rate: 11 }, { id: "480P", label: "480p (cheaper)", rate: 7 }].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPresenterResolution(opt.id)}
                            style={{
                              padding: "6px 12px", borderRadius: 8, fontSize: 12, cursor: "pointer",
                              background: presenterResolution === opt.id ? "rgba(0,210,255,0.15)" : "var(--onyx-bg)",
                              border: `1px solid ${presenterResolution === opt.id ? "rgba(0,210,255,0.5)" : "rgba(255,255,255,0.12)"}`,
                              color: presenterResolution === opt.id ? "#00d2ff" : "var(--onyx-text)",
                            }}
                          >
                            {opt.label} · about {opt.rate} cr/second
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
            </SettingsSection>
            )}

            <SettingsSection id="advanced" title="Advanced" summary={sectionSummaries.advanced} open={openSections.advanced} onToggle={toggleSection}>
                {/* Motion Reference URL -- Kling-only: submitSceneJob only ever
                    attaches this for models with supportsRefs (currently just
                    kling-2.6-pro); for every other model it was already a
                    silent no-op, just never communicated in the UI. Gating it
                    here instead of just adding a caption, since showing a
                    working-looking field for 4 of 5 models that quietly does
                    nothing is worse than hiding it -- see the 2026-08-07
                    motionRefUrl/styleRefUrl investigation. */}
                {showMotionRef && (
                  <div style={{
                    padding: "10px 14px", borderRadius: 10,
                    background: "var(--onyx-bg-2)", border: `1px solid ${motionRefUrl.trim() ? "rgba(0,210,255,0.4)" : "rgba(255,255,255,0.08)"}`,
                  }}>
                    <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Motion Reference</div>
                    <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 8 }}>
                      Paste a URL to a video — used to transfer motion style across all scenes.
                      {" "}Only takes effect from Scene 2 onward, and only with Character Lock enabled above
                      {characterLock ? "." : " (currently off)."}
                    </div>
                    <input
                      type="url"
                      value={motionRefUrl}
                      onChange={(e) => setMotionRefUrl(e.target.value)}
                      placeholder="https://example.com/motion-ref.mp4"
                      style={{
                        width: "100%", padding: "8px 10px", borderRadius: 8,
                        border: "1px solid rgba(255,255,255,0.12)",
                        background: "var(--onyx-bg)", color: "var(--onyx-text)", fontSize: 13,
                        boxSizing: "border-box",
                      }}
                    />
                  </div>
                )}

            <div style={{ fontWeight: 600, fontSize: 14, margin: showMotionRef ? "12px 0 6px" : "0 0 6px" }}>Prompt chips</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {STYLE_CHIPS.map((chip) => {
                const active = script.includes(chip.modifier);
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setScript((prev) => appendChipModifier(prev, chip))}
                    title={chip.modifier}
                    style={{
                      padding: "6px 12px",
                      borderRadius: 20,
                      border: `1px solid ${active ? "rgba(77,208,255,0.5)" : "var(--onyx-hairline-strong)"}`,
                      background: active ? "rgba(77,208,255,0.12)" : "var(--onyx-surface)",
                      color: active ? "#4dd0ff" : "var(--onyx-text-dim)",
                      cursor: "pointer",
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
            </SettingsSection>
          </div>
        </div>
        )}

        {showUpgradeModal ? (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.7)",
              display: "grid",
              placeItems: "center",
              padding: 20
            }}
          >
            <div
              style={{
                width: "100%",
                maxWidth: 420,
                background: "var(--onyx-bg-2)",
                borderRadius: 18,
                padding: 24,
                border: "1px solid rgba(255,255,255,0.08)"
              }}
            >
              {/* Native apps: neutral text only, no upgrade link (src/utils/nativeApp.js). */}
              {purchasesAllowed() ? (
                <>
                  <h3 style={{ marginTop: 0 }}>Not enough credits</h3>
                  <p style={{ opacity: 0.8 }}>
                    Your AI video request needs {neededCredits} credits, including script analysis, but only {displayCredits} are available.
                  </p>
                </>
              ) : (
                <p style={{ marginTop: 0 }}>{NO_CREDITS_TEXT}</p>
              )}
              <div style={{ display: "flex", gap: 12, marginTop: 18 }}>
                <button
                  onClick={() => setShowUpgradeModal(false)}
                  style={{
                    flex: 1,
                    padding: 12,
                    borderRadius: 12,
                    border: "1px solid rgba(255,255,255,0.12)",
                    background: "transparent",
                    color: "var(--onyx-text)"
                  }}
                >
                  Close
                </button>
                {purchasesAllowed() && <Link
                  to="/billing"
                  style={{
                    flex: 1,
                    textAlign: "center",
                    textDecoration: "none",
                    padding: 12,
                    borderRadius: 12,
                    background: "linear-gradient(90deg, #00d2ff, #3b82f6)",
                    color: "var(--onyx-text)",
                    fontWeight: 700
                  }}
                >
                  Upgrade
                </Link>}
              </div>
            </div>
          </div>
        ) : null}

        {presenterReview && (
          <TalkingPresenterReview
            review={presenterReview.data}
            loading={presenterReview.loading}
            videoModelLabel={selectedModelOption.label}
            cappedAt={presenterReview.cappedAt}
            credits={credits}
            onToggle={(sceneIndex, useVideo) => presenterReviewRef.current?.toggle(sceneIndex, useVideo)}
            onCancel={() => presenterReviewRef.current?.resolve({ confirmed: false })}
            onConfirm={() => presenterReviewRef.current?.resolve({ confirmed: true, totalCost: presenterReview.data?.totalCost })}
          />
        )}

        {autoModelPreview && (
          <AutoModelRoutingPreview
            preview={autoModelPreview}
            modelOptions={pickerOptions}
            onOverride={(sceneIndex, modelId) => autoReviewRef.current?.override(sceneIndex, modelId)}
            onCancel={() => autoReviewRef.current?.resolve({ confirmed: false })}
            onConfirm={() => autoReviewRef.current?.resolve({ confirmed: true, overrides: autoModelPreview.overrides, totalCost: autoModelPreview.totalCost })}
          />
        )}
      </div>
    </div>
  );
}
