// Keeps the browser/phone chrome in step with the site theme: the
// <meta name="theme-color"> (address bar on mobile browsers and the PWA) and,
// in the Capacitor app, the native status bar. The theme is whatever
// <html data-theme> says ("onyx" dark, "opal" light), so this follows every
// place that switches it without each one having to call in.
export const THEME_CHROME = {
  onyx: { color: "#06080d", lightIcons: true },
  opal: { color: "#f7f7fb", lightIcons: false },
};

export function chromeFor(theme) {
  return THEME_CHROME[theme] || THEME_CHROME.onyx;
}

export function applyThemeChrome(theme, { doc = document, statusBar = null } = {}) {
  const { color, lightIcons } = chromeFor(theme);
  const meta = doc.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", color);
  if (statusBar) {
    // Capacitor naming: Style.Dark = light icons on a dark bar.
    statusBar.setStyle(lightIcons ? "DARK" : "LIGHT");
    statusBar.setBackgroundColor(color);
  }
}

export function watchThemeChrome(statusBar = null, doc = document) {
  const el = doc.documentElement;
  const run = () => applyThemeChrome(el.getAttribute("data-theme"), { doc, statusBar });
  run();
  const obs = new MutationObserver(run);
  obs.observe(el, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
}
