import { useEffect, useState } from "react"
import { supabase } from "../supabaseClient"
import SEO from "../components/SEO"
import "../styles/earn.css"

const STEPS = [
  { num: 1, title: "Copy your link", desc: "Your personal link is below once you're signed in." },
  { num: 2, title: "Share it", desc: "Send it to other creators or add it to your bio." },
  { num: 3, title: "Sign-ups are recorded", desc: "When someone creates an account through your link, it is saved as your referral." },
]

function generateCode(uid) {
  const uidClean = uid.replace(/-/g, "").toUpperCase().slice(0, 6)
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
  let suffix = ""
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)]
  }
  return uidClean + suffix
}

export default function Earn() {
  const [user, setUser] = useState(null)
  const [refLink, setRefLink] = useState("")
  const [clicks, setClicks] = useState(null)
  const [credits, setCredits] = useState(null)
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const { data: userData } = await supabase.auth.getUser()
      const u = userData?.user ?? null
      setUser(u)

      if (!u) {
        setLoading(false)
        return
      }

      const uid = u.id

      // Get or create affiliate link
      let { data: link } = await supabase
        .from("affiliate_links")
        .select("ref_code")
        .eq("user_id", uid)
        .maybeSingle()

      if (!link) {
        const code = generateCode(uid)
        const { data: newLink } = await supabase
          .from("affiliate_links")
          .insert({ user_id: uid, ref_code: code })
          .select("ref_code")
          .maybeSingle()
        if (!newLink) {
          const { data: existing } = await supabase
            .from("affiliate_links")
            .select("ref_code")
            .eq("user_id", uid)
            .maybeSingle()
          link = existing
        } else {
          link = newLink
        }
      }

      if (link?.ref_code) {
        setRefLink(window.location.origin + "/?ref=" + link.ref_code)

        const { data: clickRows } = await supabase
          .from("affiliate_clicks")
          .select("*")
          .eq("ref_code", link.ref_code)
        setClicks(clickRows?.length ?? 0)
      }

      const { data: rewardRows } = await supabase
        .from("affiliate_rewards")
        .select("credits_awarded")
        .eq("referrer_id", uid)

      let total = 0
      if (rewardRows) rewardRows.forEach((r) => { total += r.credits_awarded })
      setCredits(total)

      setLoading(false)
    }

    load()
  }, [])

  function handleCopy() {
    if (!refLink) return
    navigator.clipboard.writeText(refLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="earn">
      <SEO
        title="Referral links"
        description="Share your Onyx Reelz link and see how many people click it. Referral rewards are being updated."
        path="/earn"
      />
      <div className="earn-wrap">
        <header className="earn-hero">
          <h1>Share Onyx Reelz</h1>
          <p>Get your own link and see how many people click it.</p>
          <p className="earn-note">Referral rewards are being updated, so no credits are being awarded for referrals at the moment.</p>
        </header>

        <div className="earn-steps">
          {STEPS.map(step => (
            <div key={step.num} className="earn-card">
              <span className="earn-num">{step.num}</span>
              <h2>{step.title}</h2>
              <p>{step.desc}</p>
            </div>
          ))}
        </div>

        {loading ? (
          <p className="earn-loading">Loading…</p>
        ) : user ? (
          <>
            <div className="earn-card">
              <h2>Your referral link</h2>
              <div className="earn-link">
                <input readOnly value={refLink} aria-label="Your referral link" />
                <button type="button" className="earn-btn" onClick={handleCopy}>{copied ? "Copied!" : "Copy link"}</button>
              </div>
            </div>
            <div className="earn-stats">
              <div className="earn-card"><span>Link clicks</span><strong>{clicks ?? "—"}</strong></div>
              <div className="earn-card"><span>Credits earned</span><strong>{credits ?? "—"}</strong></div>
            </div>
          </>
        ) : (
          <div className="earn-card earn-cta">
            <h2>Get your link</h2>
            <p>Create a free account to receive your referral link.</p>
            <a className="earn-btn" href="/signup">Sign up for free</a>
          </div>
        )}
      </div>
    </div>
  )
}
