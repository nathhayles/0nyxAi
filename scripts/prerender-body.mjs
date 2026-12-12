// Renders the real React page components to static HTML at build time so the
// text of each public page exists in the raw HTML response. AI crawlers
// (GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot) and most search/social
// bots do not execute JavaScript, so without this they only see an empty
// <div id="root">. Used by scripts/prerender-seo.js, which places the result in
// a <noscript> block after #root (same safe pattern as delete-account), so
// React still mounts into an untouched #root and nothing can mismatch.
//
// Never fails the build: if a page cannot be rendered it is skipped with a
// warning and keeps its metadata-only prerender.

import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// Page modules import the Supabase client at load time; give it harmless
// placeholders so rendering works without real credentials on the build box.
process.env.VITE_SUPABASE_URL ||= "https://placeholder.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY ||= "placeholder-anon-key";

// "/" is auth-gated in App.jsx, so map the public landing page explicitly.
const EXPLICIT = { "/": "LandingPage" };

function buildRouteMap() {
  const app = readFileSync(join(ROOT, "src/App.jsx"), "utf-8");
  const comps = {};
  for (const m of app.matchAll(/(?:const|import)\s+(\w+)\s*(?:=\s*lazy\(\(\)\s*=>\s*import\(|from\s+)["']\.\/pages\/(\w+)(?:\.jsx)?["']/g)) comps[m[1]] = m[2];
  const routes = { ...EXPLICIT };
  for (const m of app.matchAll(/<Route\s+path="([^"]+)"\s+element=\{[^}]*?<(\w+)\s*\/>/g)) {
    if (comps[m[2]] && !(m[1] in routes)) routes[m[1]] = comps[m[2]];
  }
  return routes;
}

function toPlainHtml(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|svg|video|audio|iframe|canvas|button|form|input|select|textarea)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<(img|source|input|link|meta)\b[^>]*>/gi, "")
    .replace(/\s(style|class|id|data-[\w-]+|aria-[\w-]+|role|tabindex|onclick|target|rel)="[^"]*"/gi, "")
    .replace(/<\/?(div|span|section|main|nav|header|footer|article)\b[^>]*>/gi, "\n")
    .replace(/<a\s+href="(\/[^"]*)"/gi, '<a href="https://onyx-reelz.com$1"')
    .replace(/\n\s*\n+/g, "\n")
    .replace(/<(p|li|h[1-6])>\s*<\/\1>/gi, "")
    .trim();
}

export async function createBodyRenderer() {
  const [{ createServer }, React, { renderToString }, { MemoryRouter }] = await Promise.all([
    import("vite"), import("react"), import("react-dom/server"), import("react-router-dom"),
  ]);
  const vite = await createServer({
    root: ROOT, logLevel: "silent", appType: "custom",
    optimizeDeps: { noDiscovery: true, entries: [] },
    server: { middlewareMode: true, hmr: false },
  });
  const routeMap = buildRouteMap();
  const realError = console.error;

  return {
    async render(path) {
      if (["/login", "/signup", "/reset-password"].includes(path)) return null;
      const file = routeMap[path];
      if (!file) return null;
      console.error = () => {}; // React SSR warns about useLayoutEffect; harmless
      try {
        const mod = await vite.ssrLoadModule(`/src/pages/${file}.jsx`);
        const html = renderToString(React.createElement(MemoryRouter, { initialEntries: [path] }, React.createElement(mod.default)));
        const plain = toPlainHtml(html);
        return plain.replace(/<[^>]+>/g, "").trim().length > 200 ? plain : null;
      } catch (e) {
        realError(`prerender-body: skipped ${path} (${String(e.message).slice(0, 120)})`);
        return null;
      } finally {
        console.error = realError;
      }
    },
    close: () => vite.close(),
  };
}
