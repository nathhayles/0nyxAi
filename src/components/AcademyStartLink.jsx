import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

// "Start creating" link for Academy pages: signed-in readers go straight to
// Create Reel; everyone else goes to sign-up (not the login page a protected
// route would send them to).
export default function AcademyStartLink({ children, style }) {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let alive = true;
    import("../supabaseClient.js")
      .then(({ supabase }) => supabase.auth.getSession())
      .then(({ data }) => { if (alive) setSignedIn(!!data?.session); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  return <Link to={signedIn ? "/create" : "/signup"} style={style}>{children}</Link>;
}
