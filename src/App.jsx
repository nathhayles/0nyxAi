import { lazy, Suspense } from "react";
import { Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { TOKEN_EXPIRY_BUFFER_SECONDS } from "./utils/auth.js";
import Navbar from "./components/Navbar";
import AmbassadorFeatureGate from "./components/AmbassadorFeatureGate.jsx";

import LandingPage from "./pages/LandingPage";
import ProtectedRoute from "./components/ProtectedRoute";
import TipLayer from "./components/TipLayer.jsx";

import { getAuthHeaders } from "./utils/auth";
import { listenForDeepLinks, isNative } from "./capacitor.js";
import { purchasesAllowed } from "./utils/nativeApp.js";
import { initAttribution } from "./utils/attribution.js";
import WelcomeVideo from "./components/WelcomeVideo.jsx";

const Signup = lazy(() => import("./pages/Signup"));
const Admin = lazy(() => import("./pages/Admin"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Create = lazy(() => import("./pages/Create"));
const ComparePage = lazy(() => import("./pages/ComparePage"));
const EditorV2 = lazy(() => import("./pages/EditorV2"));
const Review = lazy(() => import("./pages/Review"));
const PricingPage = lazy(() => import("./pages/PricingPage"));
const Earn = lazy(() => import("./pages/Earn"));
const TermsPage = lazy(() => import("./pages/TermsPage"));
const Learn = lazy(() => import("./pages/Learn"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogAiVideoMarketingBudget = lazy(() => import("./pages/BlogAiVideoMarketingBudget"));
const BlogReshootAndStyleSystemLaunch = lazy(() => import("./pages/BlogReshootAndStyleSystemLaunch"));
const LearnKlingPrompting = lazy(() => import("./pages/LearnKlingPrompting"));
const LearnSeedancePrompting = lazy(() => import("./pages/LearnSeedancePrompting"));
const LearnSeedance25Prompting = lazy(() => import("./pages/LearnSeedance25Prompting"));
const LearnReshootEditing = lazy(() => import("./pages/LearnReshootEditing"));
const LearnWanPrompting = lazy(() => import("./pages/LearnWanPrompting"));
const LearnVeoPrompting = lazy(() => import("./pages/LearnVeoPrompting"));
const LearnChoosingAModel = lazy(() => import("./pages/LearnChoosingAModel"));
const LearnEditorTools = lazy(() => import("./pages/LearnEditorTools"));
const LearnCharacterConsistency = lazy(() => import("./pages/LearnCharacterConsistency"));
const LearnCameraGlossary = lazy(() => import("./pages/LearnCameraGlossary"));
const LearnChildrensContent = lazy(() => import("./pages/LearnChildrensContent"));
const LearnHistoricalCinematic = lazy(() => import("./pages/LearnHistoricalCinematic"));
const LearnMarketingBranding = lazy(() => import("./pages/LearnMarketingBranding"));
const LearnInfluencerContent = lazy(() => import("./pages/LearnInfluencerContent"));
const LearnMusicPromotion = lazy(() => import("./pages/LearnMusicPromotion"));
const LearnMusicVideo = lazy(() => import("./pages/LearnMusicVideo"));
const LearnVideoPricing = lazy(() => import("./pages/LearnVideoPricing"));
const LearnModelComparison = lazy(() => import("./pages/LearnModelComparison"));
const LearnEuAiActDisclosure = lazy(() => import("./pages/LearnEuAiActDisclosure"));
const LearnMagicResize = lazy(() => import("./pages/LearnMagicResize"));
const LearnAudioToVideo = lazy(() => import("./pages/LearnAudioToVideo"));
const LearnVsHiggsfield = lazy(() => import("./pages/LearnVsHiggsfield"));
const LearnChooseVideoGenerator = lazy(() => import("./pages/LearnChooseVideoGenerator"));
const LearnStickManReels = lazy(() => import("./pages/LearnStickManReels"));
const LearnTemplates = lazy(() => import("./pages/LearnTemplates"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const DeleteAccountPage = lazy(() => import("./pages/DeleteAccountPage"));
const Account = lazy(() => import("./pages/Account"));
const AccountDeletionPending = lazy(() => import("./pages/AccountDeletionPending"));
const Preview = lazy(() => import("./pages/Preview"));
const Studio = lazy(() => import("./pages/Studio"));
const Campaign = lazy(() => import("./pages/Campaign"));
const Music = lazy(() => import("./pages/Music"));
const UrlToVideo = lazy(() => import("./pages/UrlToVideo"));
const PptToVideo = lazy(() => import("./pages/PptToVideo"));
const AudioToVideo = lazy(() => import("./pages/AudioToVideo"));
const Publish = lazy(() => import("./pages/Publish"));
const Planner = lazy(() => import("./pages/Planner"));
const BrandingPanel = lazy(() => import("./components/BrandingPanel"));
const ScreenRecorder = lazy(() => import("./pages/ScreenRecorder.jsx"));
const WebcamRecorder = lazy(() => import("./pages/WebcamRecorder.jsx"));
const ViralHooks = lazy(() => import("./pages/ViralHooks.jsx"));
const ContentPlan = lazy(() => import("./pages/ContentPlan.jsx"));
const VideoToReel = lazy(() => import("./pages/VideoToReel.jsx"));
const ReshootVideo = lazy(() => import("./pages/ReshootVideo.jsx"));
const ProjectsPage = lazy(() => import("./pages/ProjectsPage.jsx"));
const Support = lazy(() => import("./pages/Support.jsx"));
const Characters = lazy(() => import("./pages/Characters.jsx"));
const Login = lazy(() => import("./components/Login"));
const ResetPassword = lazy(() => import("./components/ResetPassword"));
const ChatBot = lazy(() => import("./components/ChatBot"));

/*
------------------------
REFERRAL TRACKING
Stored immediately; Supabase write deferred via dynamic import.
------------------------
*/

const params = new URLSearchParams(window.location.search)
const ref = params.get("ref")

if (ref) {
  localStorage.setItem("referral_code", ref)
  ;(async () => {
    try {
      const { supabase } = await import("./supabaseClient")
      await supabase.from("affiliate_clicks").insert({ ref_code: ref, ip: "unknown" })
    } catch (err) {
      console.error("Affiliate tracking error", err)
    }
  })()
}

// Read UTMs/referrer into memory only for the signup request (see utils/attribution.js). Nothing is stored on the device.
initAttribution()

/*
------------------------
SYNC SESSION CHECK
Read the Supabase auth token from localStorage synchronously so
the initial React render has the correct auth state without waiting
for the async Supabase SDK to load.
------------------------
*/
function getLocalSessionSync() {
  try {
    const projectRef = import.meta.env.VITE_SUPABASE_URL?.split("//")[1]?.split(".")[0];
    const raw = localStorage.getItem(`sb-${projectRef}-auth-token`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const expiresAt = parsed?.expires_at ?? 0;
    return expiresAt > Math.floor(Date.now() / 1000) ? parsed : null;
  } catch { return null; }
}

function MobileBanner() {
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem("mobile_banner_dismissed") === "1");
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const dismiss = () => {
    sessionStorage.setItem("mobile_banner_dismissed", "1");
    setDismissed(true);
  };

  const submitEmail = async (e) => {
    e.preventDefault();
    if (!email) return;
    try {
      const { supabase } = await import("./supabaseClient");
      await supabase.from("mobile_waitlist").insert({ email });
    } catch {}
    setSubmitted(true);
    setTimeout(dismiss, 1800);
  };

  // Inside the store app the phone IS the product, so "best on desktop / notify me when mobile launches" makes no sense there.
  if (!isMobile || dismissed || isNative()) return null;

  return (
    <div style={{ background: "var(--onyx-bg-2)", borderBottom: "2px solid var(--banner-accent)", padding: "14px 20px", display: "flex", flexDirection: "column", alignItems: "center", gap: 10, fontSize: 13, color: "var(--onyx-text)", textAlign: "center", position: "relative" }}>
      <button onClick={dismiss} style={{ position: "absolute", top: 4, right: 4, width: 40, height: 40, background: "none", border: "none", color: "var(--onyx-text-dim)", fontSize: 18, cursor: "pointer", lineHeight: 1 }}>×</button>
      <span style={{ fontSize: 20 }}>💻</span>
      <p style={{ margin: 0, lineHeight: 1.5 }}>
        <strong style={{ color: "var(--banner-accent)" }}>Best on desktop.</strong> This app is optimised for larger screens — some features may be limited on mobile. You can still sign up and access your account here.
      </p>
      {!showEmailForm && !submitted && (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <button
            onClick={() => setShowEmailForm(true)}
            style={{ padding: "10px 16px", minHeight: 40, borderRadius: 6, border: "1px solid var(--banner-accent)", background: "transparent", color: "var(--banner-accent)", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
          >
            Notify me when mobile launches
          </button>
          <button
            onClick={dismiss}
            style={{ padding: "10px 16px", minHeight: 40, borderRadius: 6, border: "1px solid var(--onyx-hairline-strong)", background: "transparent", color: "var(--onyx-text-dim)", fontSize: 12, cursor: "pointer" }}
          >
            Continue anyway
          </button>
        </div>
      )}
      {showEmailForm && !submitted && (
        <form onSubmit={submitEmail} style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="your@email.com"
            required
            style={{ padding: "7px 12px", borderRadius: 6, border: "1px solid var(--banner-accent)", background: "var(--onyx-bg)", color: "var(--onyx-text)", fontSize: 13, minWidth: 200 }}
          />
          <button type="submit" style={{ padding: "7px 14px", borderRadius: 6, border: "none", background: "var(--banner-accent)", color: "var(--onyx-bg)", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
            Notify me
          </button>
          <button type="button" onClick={dismiss} style={{ padding: "7px 12px", borderRadius: 6, border: "1px solid var(--onyx-hairline-strong)", background: "transparent", color: "var(--onyx-text-dim)", fontSize: 12, cursor: "pointer" }}>
            Skip
          </button>
        </form>
      )}
      {submitted && <p style={{ margin: 0, color: "var(--banner-ok)", fontWeight: 600 }}>You're on the list! We'll let you know when mobile launches.</p>}
    </div>
  );
}

function AppFooter() {
  return (
    <footer style={{
      borderTop: "0.5px solid var(--onyx-hairline)",
      background: "var(--nav-bg)",
      backdropFilter: "blur(20px)",
      padding: "20px 40px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 16,
      fontSize: 13,
      color: "var(--onyx-text-dim)",
      fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    }}>
      <div style={{ display:"flex", flexDirection:"column", gap: 4 }}>
        <div style={{ display:"flex", alignItems:"center", gap: 8 }}>
          <svg width={14} height={14} viewBox="0 0 24 24">
            <defs><linearGradient id="footmark" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#9eecff"/>
              <stop offset="100%" stopColor="#1d7da8"/>
            </linearGradient></defs>
            <path d="M12 2L22 12L12 22L2 12Z" fill="url(#footmark)"/>
          </svg>
          <span>© {new Date().getFullYear()} Onyx Reelz. All rights reserved.</span>
        </div>
        <span style={{ fontSize: 11, opacity: 0.7 }}>ONYX REELZ LTD is a company registered in England & Wales. Company number: 17288776. Registered office: 128 City Road, London, EC1V 2NX, United Kingdom.</span>
      </div>
      <div style={{ display:"flex", gap: 24, flexWrap:"wrap" }}>
        <a href="/features" style={{ color:"var(--onyx-text-dim)", textDecoration:"none" }}
          onMouseEnter={e=>e.target.style.color="#4dd0ff"}
          onMouseLeave={e=>e.target.style.color=""}>Features</a>
        <a href="/learn" style={{ color:"var(--onyx-text-dim)", textDecoration:"none" }}
          onMouseEnter={e=>e.target.style.color="#4dd0ff"}
          onMouseLeave={e=>e.target.style.color=""}>Learn</a>
        <a href="/blog" style={{ color:"var(--onyx-text-dim)", textDecoration:"none" }}
          onMouseEnter={e=>e.target.style.color="#4dd0ff"}
          onMouseLeave={e=>e.target.style.color=""}>Blog</a>
        <a href="/privacy" style={{ color:"var(--onyx-text-dim)", textDecoration:"none" }}
          onMouseEnter={e=>e.target.style.color="#4dd0ff"}
          onMouseLeave={e=>e.target.style.color=""}>Privacy Policy</a>
        <a href="/terms" style={{ color:"var(--onyx-text-dim)", textDecoration:"none" }}
          onMouseEnter={e=>e.target.style.color="#4dd0ff"}
          onMouseLeave={e=>e.target.style.color=""}>Terms of Service</a>
        <a href="/support" style={{ color:"var(--onyx-text-dim)", textDecoration:"none" }}
          onMouseEnter={e=>e.target.style.color="#4dd0ff"}
          onMouseLeave={e=>e.target.style.color=""}>Support</a>
        <a href="https://www.linkedin.com/company/onyx-reelz" target="_blank" rel="noreferrer"
          style={{ color:"var(--onyx-text-dim)", textDecoration:"none" }}
          onMouseEnter={e=>e.target.style.color="#4dd0ff"}
          onMouseLeave={e=>e.target.style.color=""}>LinkedIn</a>
      </div>
    </footer>
  );
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  // /review included here too -- same reasoning as /editor: it's a focused,
  // full-screen flow, and MobileBanner's "best on desktop" nag would be a
  // direct contradiction of the mobile flow the user is actually using.
  const isEditor = location.pathname.startsWith("/editor") || location.pathname.startsWith("/preview") || location.pathname.startsWith("/review");
  // Hidden here too -- not a workspace page like isEditor's routes, but a
  // locked-account state page where nav links would just walk the user
  // into other pages that independently 403 against the deletion-pending
  // middleware (see investigation, this session).
  const hideNavbar = isEditor || location.pathname === "/account-deletion-pending";
  const [session, setSession] = useState(() => getLocalSessionSync());
  const [sessionLoading, setSessionLoading] = useState(true);

  // No-op on web (see src/capacitor.js) -- catches the app being reopened
  // via its custom URL scheme after an OAuth connect or Stripe checkout
  // finishes in the system browser tab (see openExternal, used by
  // Publish.jsx/Account.jsx/PricingPage.jsx), and routes to the same
  // in-app page the backend would otherwise have redirected a browser tab
  // to. Registered once at the App root, not per-page, since the app can
  // be reopened from any state.
  useEffect(() => {
    listenForDeepLinks(navigate);
  }, [navigate]);

  useEffect(() => {
    let unsubscribe;
    import("./supabaseClient").then(({ supabase }) => {
      supabase.auth.getSession().then(({ data }) => {
        setSession(data.session);
        setSessionLoading(false);
      });
      const { data: listener } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
      unsubscribe = () => listener.subscription.unsubscribe();
    });
    return () => unsubscribe?.();
  }, []);

  // Safety net: a backgrounded tab can miss its auto-refresh tick, so on
  // regaining visibility, refresh proactively if the cached token is near expiry.
  useEffect(() => {
    const onVisibilityChange = async () => {
      if (document.visibilityState !== "visible") return;
      const { supabase } = await import("./supabaseClient");
      const { data } = await supabase.auth.getSession();
      const expiresAt = data?.session?.expires_at;
      if (!expiresAt) return;
      const secondsRemaining = expiresAt - Math.floor(Date.now() / 1000);
      if (secondsRemaining <= TOKEN_EXPIRY_BUFFER_SECONDS) {
        await supabase.auth.refreshSession();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  useEffect(() => {
    const bgRoutes = ["/", "/login", "/signup", "/pricing", "/terms", "/privacy", "/earn", "/account", "/dashboard"];
    if (bgRoutes.includes(location.pathname)) {
      document.body.classList.add("has-bg");
    } else {
      document.body.classList.remove("has-bg");
    }
  }, [location.pathname]);

  return (
    <div>
      {!hideNavbar && location.pathname !== "/" && <Navbar session={session} />}
      {!isEditor && location.pathname !== "/" && <MobileBanner />}

      <TipLayer />
      <Suspense fallback={null}>
      <main>
      <Routes>

        {/* The native apps never open on the marketing home page: "/" goes
            to the dashboard when signed in, else to login. */}
        <Route
          path="/"
          element={
            isNative()
              ? (sessionLoading ? null : <Navigate to={session ? "/dashboard" : "/login"} replace />)
              : <LandingPage session={session} />
          }
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute session={session} sessionLoading={sessionLoading}>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/create"
          element={
            <ProtectedRoute session={session} sessionLoading={sessionLoading}>
              <Create />
            </ProtectedRoute>
          }
        />

        <Route
          path="/editor"
          element={
            <ProtectedRoute session={session} sessionLoading={sessionLoading}>
              {/* key={location.key} forces a full remount on every navigation into
                  this route, even when the pathname is unchanged (e.g. Create.jsx
                  navigating to /editor-v2 while an editor instance from an earlier
                  navigation is still mounted). Without this, EditorV2's `reelId`
                  state -- initialized once via a lazy useState(() => new
                  URLSearchParams(...).get("reelId")) -- never re-reads the new
                  URL, so it keeps showing whatever reel was previously open
                  instead of the one the caller just generated/selected. Found
                  2026-08-16, fixed 2026-08-15. */}
              <EditorV2 key={location.key} />
            </ProtectedRoute>
          }
        />

        <Route
          path="/editor-v2"
          element={
            <ProtectedRoute session={session} sessionLoading={sessionLoading}>
              <EditorV2 key={location.key} />
            </ProtectedRoute>
          }
        />

        <Route
          path="/review"
          element={
            <ProtectedRoute session={session} sessionLoading={sessionLoading}>
              {/* Same key={location.key} remount-on-navigation need as /editor
                  above -- Review.jsx reads reelId once via the same lazy
                  useState(() => new URLSearchParams(...)) pattern. */}
              <Review key={location.key} />
            </ProtectedRoute>
          }
        />

        {/* No purchasing in the native apps (src/utils/nativeApp.js). */}
        <Route path="/pricing" element={purchasesAllowed() ? <PricingPage /> : <Navigate to="/dashboard" replace />} />
        <Route path="/earn" element={<Earn />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/learn" element={<Learn />} />
        <Route path="/learn/kling-prompting" element={<LearnKlingPrompting />} />
        <Route path="/learn/seedance-prompting" element={<LearnSeedancePrompting />} />
        <Route path="/learn/seedance-2-5-prompting" element={<LearnSeedance25Prompting />} />
        <Route path="/learn/reshoot-editing" element={<LearnReshootEditing />} />
        <Route path="/learn/wan-prompting" element={<LearnWanPrompting />} />
        <Route path="/learn/veo-prompting" element={<LearnVeoPrompting />} />
        <Route path="/learn/choosing-a-model" element={<LearnChoosingAModel />} />
        <Route path="/learn/editor-tools" element={<LearnEditorTools />} />
        <Route path="/learn/character-consistency" element={<LearnCharacterConsistency />} />
        <Route path="/learn/camera-glossary" element={<LearnCameraGlossary />} />
        <Route path="/learn/childrens-content" element={<LearnChildrensContent />} />
        <Route path="/learn/historical-cinematic" element={<LearnHistoricalCinematic />} />
        <Route path="/learn/marketing-branding" element={<LearnMarketingBranding />} />
        <Route path="/learn/influencer-content" element={<LearnInfluencerContent />} />
        <Route path="/learn/music-promotion" element={<LearnMusicPromotion />} />
        <Route path="/learn/music-video" element={<LearnMusicVideo />} />
        <Route path="/learn/ai-video-pricing" element={<LearnVideoPricing />} />
        <Route path="/learn/model-comparison" element={<LearnModelComparison />} />
        <Route path="/learn/eu-ai-act-disclosure" element={<LearnEuAiActDisclosure />} />
        <Route path="/learn/magic-resize" element={<LearnMagicResize />} />
        <Route path="/learn/audio-to-video" element={<LearnAudioToVideo />} />
        <Route path="/learn/onyx-reelz-vs-higgsfield" element={<LearnVsHiggsfield />} />
        <Route path="/learn/best-ai-video-generator-with-voiceover" element={<LearnChooseVideoGenerator />} />
        <Route path="/learn/stick-man-reels" element={<LearnStickManReels />} />
        <Route path="/learn/templates" element={<LearnTemplates />} />
        <Route path="/blog" element={<Blog />} />
        <Route path="/blog/ai-video-marketing-budget" element={<BlogAiVideoMarketingBudget />} />
        <Route path="/blog/reshoot-and-style-system-launch" element={<BlogReshootAndStyleSystemLaunch />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/delete-account" element={<DeleteAccountPage />} />
        <Route path="/account" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><Account /></ProtectedRoute>} />
        <Route path="/account-deletion-pending" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><AccountDeletionPending /></ProtectedRoute>} />
        <Route path="/branding" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><BrandingPanel onApply={(brand) => navigate("/projects", { state: { applyBrandId: brand.id } })} /></ProtectedRoute>} />

        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/preview/:id" element={<Preview />} />

        <Route
          path="/studio"
          element={
            <ProtectedRoute session={session} sessionLoading={sessionLoading}>
              <Studio />
              <WelcomeVideo />
            </ProtectedRoute>
          }
        />

        <Route
          path="/campaign"
          element={
            <ProtectedRoute session={session} sessionLoading={sessionLoading}>
              <Campaign />
            </ProtectedRoute>
          }
        />

        <Route
          path="/music"
          element={
            <ProtectedRoute session={session} sessionLoading={sessionLoading}>
              <AmbassadorFeatureGate feature="musicGeneration" title="Music Studio"><Music /></AmbassadorFeatureGate>
            </ProtectedRoute>
          }
        />

        <Route path="/url-to-video" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><UrlToVideo /></ProtectedRoute>} />
        <Route path="/ppt-to-video" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><PptToVideo /></ProtectedRoute>} />
        <Route path="/audio-to-video" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><AudioToVideo /></ProtectedRoute>} />
        <Route path="/compare" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><AmbassadorFeatureGate feature="compare" title="Model Compare"><ComparePage /></AmbassadorFeatureGate></ProtectedRoute>} />
        <Route path="/publish" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><Publish /></ProtectedRoute>} />
        <Route path="/scheduler" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><Publish /></ProtectedRoute>} />
        <Route path="/planner" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><Planner /></ProtectedRoute>} />
        <Route path="/screen-recorder" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><ScreenRecorder /></ProtectedRoute>} />
        <Route path="/webcam-recorder" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><WebcamRecorder /></ProtectedRoute>} />
        <Route path="/viral-hooks" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><ViralHooks /></ProtectedRoute>} />
        <Route path="/content-plan" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><ContentPlan /></ProtectedRoute>} />
        <Route path="/video-to-reel" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><VideoToReel /></ProtectedRoute>} />
        <Route path="/reshoot" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><AmbassadorFeatureGate feature="reshoot" title="Reshoot"><ReshootVideo /></AmbassadorFeatureGate></ProtectedRoute>} />
        {/* 360° to Reel is on hold (part built): the address goes to the Studio. The page is kept in pages/Reframe360.jsx. */}
        <Route path="/reframe360" element={<Navigate to="/studio" replace />} />
        <Route path="/projects" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><ProjectsPage /></ProtectedRoute>} />
        <Route path="/characters" element={<ProtectedRoute session={session} sessionLoading={sessionLoading}><Characters /></ProtectedRoute>} />
        <Route path="/support" element={<Support />} />

      </Routes>
      </main>
      </Suspense>
      {!isEditor && location.pathname !== "/" && <AppFooter />}
      {!isEditor && <ChatBot />}
    </div>
  )
}
