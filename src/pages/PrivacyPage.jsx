// STALE/UNUSED — live page is served from /srv/onyx/backend/public/privacy.html via nginx exact-match, this file is not reachable in production
import SEO from "../components/SEO";

export default function PrivacyPage() {
  return (
    <div className="page" style={{ maxWidth: 800, margin: "0 auto", padding: "40px 24px", color: "var(--onyx-text)", fontFamily: "sans-serif", lineHeight: 1.7 }}>
      <SEO
        title="Privacy Policy"
        description="Onyx Reelz Privacy Policy describing what data we collect, how it's processed, and which third-party services we use."
        path="/privacy"
      />
      <h1 style={{ fontSize: 32, fontWeight: 700, marginBottom: 8 }}>Privacy Policy</h1>
      <p style={{ color: "var(--onyx-text-faint)", marginBottom: 8 }}>Last updated: December 2026</p>
      <p style={{ color: "var(--onyx-text-dim)", fontSize: 14, lineHeight: 1.6, marginBottom: 40 }}>
        Onyx Reelz<br />
        128 City Road<br />
        London, United Kingdom<br />
        EC1V 2NX
      </p>

      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>1. Who We Are</h2>
      <p>Onyx Reelz ("we", "us", "our") is an AI-powered video creation and publishing platform accessible at onyx-reelz.com. This Privacy Policy explains how we collect, use, and protect your personal information when you use our services.</p>

      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>2. Information We Collect</h2>
      <p>We collect the following types of information:</p>
      <ul style={{ paddingLeft: 24, marginTop: 8 }}>
        <li><strong>Account information:</strong> email address, password (encrypted), and profile details you provide at registration.</li>
        <li><strong>Content you create:</strong> video projects, scripts, narrations, and media files uploaded to the platform.</li>
        <li><strong>Social media tokens:</strong> OAuth access tokens for connected platforms (Instagram, TikTok, LinkedIn, YouTube) used solely to publish content on your behalf.</li>
        <li><strong>Usage data:</strong> pages visited, features used, and actions taken within the platform to improve our service.</li>
        <li><strong>Payment information:</strong> processed securely by Stripe. We do not store card details.</li>
      </ul>

      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>2a. How You Found Us (Marketing Attribution)</h2>
      <p>When you create an account we record where you came from, so we can understand which channels are worth our time. This is what we collect at signup:</p>
      <ul style={{ paddingLeft: 24, marginTop: 8 }}>
        <li><strong>Link parameters:</strong> if the link you arrived on carries campaign tags (<code>utm_source</code>, <code>utm_medium</code>, <code>utm_campaign</code>, <code>utm_content</code>, <code>utm_term</code>) and you sign up in that same visit, we save those tags.</li>
        <li><strong>Referrer:</strong> the website you came from, if your browser tells us.</li>
        <li><strong>Your answer to "How did you hear about Onyx?"</strong> This question is optional. If you choose "Other" you can add up to 100 characters of text. Skipping it makes no difference to your account.</li>
      </ul>
      <p>We also record when you reach a few milestones (creating an account, your first reel, your first AI generation, your first export, your first publish and your first purchase) against your account, together with these details, so we can see which channels lead to real use.</p>
      <p><strong>Nothing is stored on your device for this.</strong> We do not use cookies, local storage or similar technology for attribution. When you arrive on our site, the campaign tags and referrer are read and held in your browser's memory only. They are sent to us only if you sign up in that same visit, and they are forgotten as soon as the page is reloaded or closed. If your browser sends a Global Privacy Control or Do Not Track signal, we do not read the campaign tags or referrer at all. Your answer to "How did you hear about Onyx?" is sent only if you choose one.</p>
      <p><strong>Why we do this and our lawful basis:</strong> to understand which channels work so we can decide where to spend our time and money. We rely on legitimate interests (UK GDPR Article 6(1)(f)). We think the impact on you is low, because the information is limited and is not used to profile you or to show you advertising. You can object at any time by emailing <a href="mailto:privacy@onyx-reelz.com" style={{ color: "#4dd0ff" }}>privacy@onyx-reelz.com</a>.</p>
      <p><strong>How long we keep it:</strong> 12 months. If you delete your account, the source record we hold for you is deleted with it, and the milestone records are no longer linked to your account.</p>

      {/* DRAFT wording for Nathan's approval. Not legal advice. */}
      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>2b. Marketing Emails</h2>
      <p>At signup there is an optional box, unticked by default, asking if you would like product updates and tips by email. If you tick it, we record that you agreed, the date and time, and which version of the wording you saw, so that we can show you consented. We only use your email address for marketing if you tick the box, and ticking it or not makes no difference to your account. You can withdraw your consent at any time by emailing <a href="mailto:privacy@onyx-reelz.com" style={{ color: "#4dd0ff" }}>privacy@onyx-reelz.com</a>. We keep this record for as long as you have an account.</p>

      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>3. How We Use Your Information</h2>
      <ul style={{ paddingLeft: 24, marginTop: 8 }}>
        <li>To provide and operate the Onyx Reelz platform and its features.</li>
        <li>To publish content to connected social media accounts when you explicitly request it.</li>
        <li>To process payments and manage your subscription.</li>
        <li>To send service-related emails (account confirmation, billing receipts).</li>
        <li>To improve our AI models and platform features using anonymised usage data.</li>
      </ul>

      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>4. Social Media Integrations</h2>
      <p>When you connect a social media account (Instagram, LinkedIn, YouTube), we store an access token that allows us to publish content on your behalf. We only publish content when you explicitly initiate a publish action. We do not read your social media feed, contacts, or private messages. You can disconnect any social account at any time from your Account settings, which revokes our access.</p>

      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>4a. TikTok</h2>
      <p>When you connect TikTok, we request only the <code>video.publish</code> permission. The only information we read from your TikTok account at connection time is your <code>open_id</code> — a unique account identifier. We do not read your profile information, follower data, or video list.</p>
      <p>We write to your TikTok account only when you explicitly publish a video through Onyx Reelz, including the caption text, hashtags, and your chosen privacy, duet, comment and stitch settings for that post.</p>
      <p>Your TikTok access token is stored securely and used only to publish content on your behalf when you choose to post. When you disconnect TikTok, we revoke your access token directly with TikTok's servers and delete our stored copy immediately — your token can no longer be used by us or anyone after disconnecting.</p>

      {/* DRAFT wording for Nathan's approval. Not legal advice. Facts checked against routes/youtube.js and lib/accountDeletion.js. */}
      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>4b. YouTube</h2>
      <p>Onyx Reelz uses YouTube API Services to publish videos to your YouTube channel when you ask us to. By using YouTube publishing in Onyx Reelz you are also bound by the <a href="https://www.youtube.com/t/terms" style={{ color: "#4dd0ff" }} target="_blank" rel="noopener noreferrer">YouTube Terms of Service</a>. Google's handling of your data is described in the <a href="http://www.google.com/policies/privacy" style={{ color: "#4dd0ff" }} target="_blank" rel="noopener noreferrer">Google Privacy Policy</a>.</p>
      <p><strong>What we access.</strong> When you connect YouTube, we ask Google for one permission only: to upload videos to your channel (the <code>youtube.upload</code> scope). We do not read your YouTube account or channel data. We upload a video only when you publish it or when a post you scheduled comes due.</p>
      <p>If you connected YouTube before December 2026, your Google permission may also include read-only access, which an earlier version of Onyx Reelz asked for. We no longer ask for it. To remove it, disconnect YouTube in Onyx Reelz and, if you wish, connect again, or revoke access at Google as described below.</p>
      <p><strong>What we store.</strong> The access token and refresh token (and the token's expiry time) that Google gives us, which we need to publish to your channel, and a note that YouTube is connected. When a video is published we keep a record of it: the reel, the YouTube video ID and link, the time and the result. For a scheduled post we also keep its title, caption, video link and scheduled time until it has run. We send YouTube the video, title, description and tags you chose.</p>
      <p><strong>How we use it.</strong> Only to provide the publishing feature you see in Onyx Reelz. We do not use YouTube data for advertising and we do not sell it.</p>
      <p><strong>Disconnecting.</strong> In Onyx Reelz, go to <a href="/account" style={{ color: "#4dd0ff" }}>Account settings</a> and click Disconnect next to YouTube. We ask Google to revoke our access and we delete the stored access token, refresh token and expiry from our database. You can also revoke access at any time on Google's own page: <a href="https://security.google.com/settings/security/permissions" style={{ color: "#4dd0ff" }} target="_blank" rel="noopener noreferrer">https://security.google.com/settings/security/permissions</a>.</p>
      <p><strong>Deleting your account.</strong> When your account is deleted, we first ask Google to revoke our access to your YouTube account, and your stored YouTube tokens and publish records are then deleted along with the rest of your account data, as described in section 6. Videos already published to YouTube stay on YouTube, because they are on your channel; you can remove them there.</p>
      <p><strong>Questions.</strong> Email <a href="mailto:privacy@onyx-reelz.com" style={{ color: "#4dd0ff" }}>privacy@onyx-reelz.com</a>.</p>
      <p><strong>Limited Use.</strong> Onyx Reelz's use and transfer to any other app of information received from Google APIs will adhere to <a href="https://developers.google.com/terms/api-services-user-data-policy" style={{ color: "#4dd0ff" }} target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>

      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>5. Data Sharing</h2>
      <p>We do not sell your personal data. We share data only with:</p>
      <ul style={{ paddingLeft: 24, marginTop: 8 }}>
        <li><strong>Service providers:</strong> Supabase (database), Stripe (payments), HeyGen (avatar generation), ElevenLabs (voice synthesis), OpenAI, Anthropic, Luma AI, and Pexels — only as necessary to provide the service.</li>
        <li><strong>Social platforms:</strong> content and metadata you choose to publish.</li>
        <li><strong>Google / YouTube:</strong> when you publish to YouTube, the video, title, description and tags you chose are sent to YouTube through YouTube API Services. See section 4b.</li>
        <li><strong>Legal requirements:</strong> if required by law or to protect our rights.</li>
      </ul>

      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>6. Data Retention</h2>
      <p>We retain your account data for as long as your account is active. You can delete your account in the app or on the website (Account → Delete Account), or by contacting us at support@onyx-reelz.com. See <a href="/delete-account" style={{ color: "#4dd0ff" }}>Delete your account</a> for the steps and what is deleted or kept. Social media access tokens are deleted immediately when you disconnect a platform.</p>

      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>7. Security</h2>
      <p>We use industry-standard security measures including encrypted connections (HTTPS), hashed passwords, and secure token storage. No method of transmission over the internet is 100% secure, and we cannot guarantee absolute security.</p>

      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>8. Your Rights</h2>
      <p>Depending on your location, you may have rights to access, correct, or delete your personal data. To exercise these rights, contact us at support@onyx-reelz.com.</p>

      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>9. Cookies</h2>
      <p>We use essential cookies for authentication and session management. We do not use advertising or tracking cookies.</p>

      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>10. Changes to This Policy</h2>
      <p>We may update this policy from time to time. We will notify you of significant changes by email or via a notice on the platform.</p>

      <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 32, marginBottom: 12 }}>11. Contact</h2>
      <p>For privacy-related questions, contact us at <a href="mailto:support@onyx-reelz.com" style={{ color: "#4dd0ff" }}>support@onyx-reelz.com</a>.</p>
      <p style={{ marginTop: 16, color: "var(--onyx-text-dim)", fontSize: 14, lineHeight: 1.6 }}>
        Onyx Reelz<br />
        128 City Road<br />
        London, United Kingdom<br />
        EC1V 2NX
      </p>
    </div>
  );
}
