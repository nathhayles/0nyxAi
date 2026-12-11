// Single source of truth for the static/public non-Learn pages that are
// safe to prerender (no per-user data): homepage, pricing, support, login,
// signup, reset-password, delete-account (the public account-deletion page
// Google Play requires). Same pattern as src/data/learnPagesSeo.js — one
// copy imported by both the live SPA page and scripts/prerender-seo.js.
//
// Note: /terms and /privacy are NOT here -- they're already served as
// separate hand-maintained static HTML files directly by nginx
// (location = /terms / = /privacy, see /etc/nginx/sites-available/onyx-reelz.com),
// bypassing the SPA entirely. TermsPage.jsx/PrivacyPage.jsx are dead code in
// production, so there's nothing to prerender for those two routes.

export const staticPages = [
  {
    title: "Delete your account",
    description: "How to delete your Onyx Reelz account in the app, on the website or by email, what is deleted, and what is kept anonymised.",
    path: "/delete-account",
    ogType: "website",
    schemaType: "WebPage",
    // Plain-HTML copy of the essentials for visitors and crawlers without
    // JavaScript (scripts/prerender-seo.js puts it in <noscript> next to
    // #root). Keep in step with src/pages/DeleteAccountPage.jsx.
    noscriptHtml: [
      "<h1>Delete your Onyx Reelz account</h1>",
      "<p>This explains how to delete your account for Onyx Reelz (the Onyx Reelz app for iOS and Android, and onyx-reelz.com).</p>",
      "<h2>In the app or on the website</h2>",
      "<ol><li>Sign in to the Onyx Reelz app, or to onyx-reelz.com.</li><li>Open Account.</li><li>Scroll to the Danger Zone and tap Delete Account.</li><li>Enter your current password and type DELETE to confirm.</li></ol>",
      "<p>Deletion starts within a few minutes and can be cancelled until then by signing in again.</p>",
      "<h2>By email</h2>",
      "<p>If you can't sign in, email <a href=\"mailto:privacy@onyx-reelz.com?subject=Delete%20My%20Data\">privacy@onyx-reelz.com</a> from the email address on your account, with the subject \"Delete My Data\". We'll confirm the request and delete the account within 30 days.</p>",
      "<p>Your sign-in, profile, projects, uploaded and generated media, scheduled posts and connected accounts are deleted. Credit and payment ledger entries, generation records, feedback text and aggregate statistics are kept with your name, email and account link removed. Details: <a href=\"https://onyx-reelz.com/privacy\">Privacy Policy</a>.</p>",
    ].join(""),
  },
  {
    title: "AI Video Editor & Maker",
    description: "Onyx Reelz is an AI video editor and maker: turn a script into a reel with AI voiceover and captions, then post to YouTube & LinkedIn. TikTok & Instagram coming soon.",
    path: "/",
    ogType: "website",
    schemaType: "WebSite",
  },
  {
    title: "Pricing — AI Video Editing Software",
    description: "Onyx Reelz is free to use, no card required. Buy credits from $5 (never expire) for AI generation, voiceover, and music, or add Unlimited Brands / Auto-posting for $15/month, billed via Stripe.",
    path: "/pricing",
    ogType: "website",
    schemaType: "WebPage",
  },
  {
    title: "Support & FAQ",
    description: "Find answers about getting started, brand kits, captions, and audio features in Onyx Reelz.",
    path: "/support",
    ogType: "website",
    schemaType: "WebPage",
  },
  {
    title: "Log In",
    description: "Log in to your Onyx Reelz account to access your video projects and dashboard.",
    path: "/login",
    ogType: "website",
    schemaType: "WebPage",
  },
  {
    title: "Sign Up",
    description: "Create a free Onyx Reelz account to start making AI-generated videos.",
    path: "/signup",
    ogType: "website",
    schemaType: "WebPage",
  },
  {
    title: "Reset Password",
    description: "Reset the password for your Onyx Reelz account.",
    path: "/reset-password",
    ogType: "website",
    schemaType: "WebPage",
  },
];
