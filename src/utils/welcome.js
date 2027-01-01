// The welcome video is for people who sign up from this date on; anyone older already knows their way round.
const FROM = Date.parse("2027-01-01T00:00:00Z");

// Shown until they tick "Don't show this again", at most once per browser session. ?welcome=1 always shows it (to preview).
export function shouldShowWelcome(user, { seen = false, search = "" } = {}) {
  if (!user) return false;
  if (new URLSearchParams(search).get("welcome") === "1") return true;
  return !seen && !user.user_metadata?.welcome_hidden && Date.parse(user.created_at) >= FROM;
}
