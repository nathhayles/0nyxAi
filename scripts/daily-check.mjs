// Daily click-through of the live site, run from GitHub Actions (.github/workflows/daily-check.yml).
// Needs a dedicated test account with ZERO credits: E2E_EMAIL and E2E_PASSWORD.
// It never generates anything; see daily-check-lib.mjs. Logs are public, so it prints step names only.
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { allowed, assertZeroBalance, safeMessage, leftovers, TITLE_PREFIX } from "./daily-check-lib.mjs";

const SITE = (process.env.SITE_URL || "https://onyx-reelz.com").replace(/\/$/, "");
const { E2E_EMAIL, E2E_PASSWORD, PLAYWRIGHT_DIR, CHROMIUM_PATH, REASON_FILE } = process.env;
const PAGES = ["/dashboard", "/create", "/projects", "/music", "/pricing"];

let step = "starting";
const next = (name) => { step = name; console.log(`- ${name}`); };
const fail = (message) => { throw new Error(message); };

async function run() {
  if (!E2E_EMAIL || !E2E_PASSWORD) fail("E2E_EMAIL / E2E_PASSWORD are not set");
  const { chromium } = createRequire(`${PLAYWRIGHT_DIR || process.cwd()}/`)("playwright");
  const browser = await chromium.launch(CHROMIUM_PATH ? { executablePath: CHROMIUM_PATH } : {});
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
  await context.route("**/*", (route) => {
    const req = route.request();
    return allowed({ method: req.method(), url: req.url() }, SITE) ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(45_000);
  const crashes = [];
  page.on("pageerror", (e) => crashes.push(e.name));

  // The app's own API, called from the page with the signed-in session.
  const api = (method, path, body) => page.evaluate(async ({ method, path, body }) => {
    const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
    const token = key && JSON.parse(localStorage.getItem(key))?.access_token;
    const res = await fetch(path, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  }, { method, path, body });

  const visit = async (path) => {
    await page.goto(SITE + path, { waitUntil: "load" });
    await page.waitForTimeout(3000);
    if (new URL(page.url()).pathname.startsWith("/login")) fail(`${path} sent a signed-in user to the sign-in page`);
    const text = await page.locator("body").innerText();
    if (text.includes("Something went wrong")) fail(`${path} shows the error screen`);
    if (text.trim().length < 40) fail(`${path} is blank`);
    return text;
  };

  try {
    next("sign in");
    await page.goto(`${SITE}/login`);
    await page.locator('input[type="email"]').fill(E2E_EMAIL);
    await page.locator('input[type="password"]').fill(E2E_PASSWORD);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((u) => u.pathname === "/dashboard");

    next("check the balance is zero");
    const balance = await api("GET", "/api/credits/balance");
    assertZeroBalance(balance.status === 200 ? balance.body : null);

    for (const path of PAGES) {
      next(`load ${path}`);
      const text = await visit(path);
      if (path === "/pricing" && !/\$\d/.test(text)) fail("the pricing page shows no prices");
    }

    let id = null;
    try {
      next("create a test project");
      for (const old of leftovers((await api("GET", "/api/reels")).body)) await api("DELETE", `/api/reels/${old.id}`);
      const created = await api("POST", "/api/reels", {
        title: `${TITLE_PREFIX} ${new Date().toISOString()}`,
        scenes: [{ id: 1, duration: 5, mode: "ai", action: "A lighthouse at dusk" }],
        ratio: "9:16",
        status: "draft",
      });
      id = created.body?.id;
      if (!id) fail(`creating a project returned ${created.status}`);

      next("check the editor shows a price");
      await page.goto(`${SITE}/editor-v2?reelId=${id}`);
      await page.getByText(/Estimated cost:[\s\S]*?\d+ credits/).first().waitFor();

      next("open the camera picker");
      const picker = page.getByRole("button", { name: /Camera & lighting/ }).first();
      await picker.click();
      await page.getByText("What do these mean?").first().waitFor();
      await picker.click();

      next("save and reload the project");
      const title = `${TITLE_PREFIX} saved ${Date.now()}`;
      await page.locator(".onyx-title").click();
      const input = page.locator(".onyx-header input[type='text'], .onyx-header input:not([type])").first();
      await input.fill(title);
      await input.press("Enter");
      let saved = false;
      for (let i = 0; i < 30 && !saved; i++) { // autosave runs every 30 seconds
        await page.waitForTimeout(3000);
        saved = (await api("GET", `/api/reels/${id}?t=${Date.now()}`)).body?.title === title;
      }
      if (!saved) fail("the change was not saved within 90 seconds");
      await page.reload();
      await page.locator(".onyx-title", { hasText: title }).waitFor();
    } finally {
      if (id) {
        const failedAt = step;
        next("delete the test project");
        const gone = await api("DELETE", `/api/reels/${id}`).then((r) => r.status === 204, () => false);
        if (gone) step = failedAt; // report the step that failed, not the cleanup after it
        else console.log("could not delete the test project; the next run removes it");
      }
    }

    next("check for errors");
    if (crashes.length) fail(`${crashes.length} uncaught error(s) on the pages visited: ${[...new Set(crashes)].join(", ")}`);
  } finally {
    await browser.close();
  }
}

run().then(
  () => console.log("Daily check passed."),
  (error) => {
    const reason = `failed at "${step}": ${safeMessage(error, [E2E_PASSWORD, E2E_EMAIL])}`;
    console.error(reason);
    if (REASON_FILE) writeFileSync(REASON_FILE, reason);
    process.exitCode = 1;
  },
);
