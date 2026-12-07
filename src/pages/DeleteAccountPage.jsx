// Public "Delete your Onyx Reelz account" page (Google Play requires a
// public URL that explains account deletion). No login needed. Facts here
// mirror the backend: routes/account.js (request), lib/accountDeletion.js +
// cron/processAccountDeletions.js (what is deleted / anonymised). Keep them
// in step if either changes.
import { Link } from "react-router-dom";
import SEO from "../components/SEO";
import { staticPages } from "../data/staticPagesSeo.js";

const h2 = { fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 };
const ul = { paddingLeft: 24, marginTop: 8 };
const link = { color: "#4dd0ff" };

export default function DeleteAccountPage() {
  return (
    <div className="page" style={{ maxWidth: 800, margin: "0 auto", padding: "40px 24px", color: "var(--onyx-text)", fontFamily: "sans-serif", lineHeight: 1.7 }}>
      <SEO {...staticPages.find((p) => p.path === "/delete-account")} />
      <h1 style={{ fontSize: 32, fontWeight: 700, marginBottom: 8 }}>Delete your Onyx Reelz account</h1>
      <p style={{ color: "var(--onyx-text-dim)" }}>
        This page explains how to delete your account for <strong>Onyx Reelz</strong> (the Onyx Reelz app for
        iOS and Android, and onyx-reelz.com), what is deleted, and what is kept.
      </p>

      <h2 style={h2}>Option 1: delete it yourself (in the app or on the website)</h2>
      <ol style={ul}>
        <li>Sign in to the Onyx Reelz app, or to <a href="https://onyx-reelz.com/login" style={link}>onyx-reelz.com</a>.</li>
        <li>Open <strong>Account</strong>.</li>
        <li>Scroll to the Danger Zone at the bottom and tap <strong>Delete Account</strong>.</li>
        <li>Enter your current password and type <strong>DELETE</strong> to confirm.</li>
      </ol>
      <p>
        Deletion starts within a few minutes. Until it starts you can still cancel it by signing in again and
        choosing to keep your account. After that it can't be undone.
      </p>

      <h2 style={h2}>Option 2: ask us by email</h2>
      <p>
        If you can't sign in, email <a href="mailto:privacy@onyx-reelz.com?subject=Delete%20My%20Data" style={link}>privacy@onyx-reelz.com</a> from
        the email address on your account, with the subject "Delete My Data". We'll confirm the request with you
        and delete the account within 30 days.
      </p>

      <h2 style={h2}>What is deleted</h2>
      <ul style={ul}>
        <li>Your sign-in (email and password) and your profile.</li>
        <li>Your reels and projects, scripts, captions and voiceovers.</li>
        <li>Files you uploaded and media generated for you (videos, images, audio, music), your brand kits, characters, props and their reference photos.</li>
        <li>Scheduled posts (cancelled), connections to TikTok, YouTube, Instagram/Facebook and LinkedIn (access revoked), and API keys (revoked).</li>
        <li>Any active subscription is cancelled. Unused credits are lost and can't be refunded or transferred.</li>
      </ul>
      <p>
        A file that is also used in another person's project (for example a shared stock clip) is removed from
        your account but not from theirs.
      </p>

      <h2 style={h2}>What is kept, and for how long</h2>
      <p>
        These records are kept with your name, email and account link removed, so they no longer identify you.
        They are not deleted on a schedule.
      </p>
      <ul style={ul}>
        <li>Credit and payment ledger entries (amounts and dates only), for accounting.</li>
        <li>Records of AI generations and exports (with their media links and details removed), for usage statistics.</li>
        <li>Feedback you sent us (the text only).</li>
        <li>Aggregate usage statistics.</li>
      </ul>
      <p>
        Payments are processed by Stripe, which keeps its own payment records as required by law. Audio processed
        with Fadr (stem splitting) and avatar videos made with HeyGen are processed under one shared Onyx Reelz
        account with each provider, so we can't ask them to delete only your content; they keep it under their
        own retention terms. See
        our <Link to="/privacy" style={link}>Privacy Policy</Link> for more.
      </p>

      <h2 style={h2}>Questions</h2>
      <p>Email <a href="mailto:privacy@onyx-reelz.com" style={link}>privacy@onyx-reelz.com</a>.</p>
    </div>
  );
}
