const { _electron } = require("playwright-core");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { buildChromeUserAgent, isAuthPopup } = require("../electron/browser-session.cjs");

(async () => {
  // Unit checks for Chrome UA & OAuth popup detection
  const ua = buildChromeUserAgent(
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) aven-studio/0.1.0 Chrome/136.0.0.0 Electron/37.0.0 Safari/537.36",
  );
  assert.ok(ua.includes("Chrome/136.0.0.0"), "UA must keep Chrome version");
  assert.ok(!/Electron\//i.test(ua), "UA must strip Electron token");
  assert.ok(!/aven-studio\//i.test(ua), "UA must strip app name");
  assert.equal(isAuthPopup("https://accounts.google.com/o/oauth2/v2/auth", "foreground-tab", ""), false);
  assert.equal(isAuthPopup("https://accounts.google.com/o/oauth2/v2/auth", "new-window", ""), true);
  assert.equal(isAuthPopup("https://example.com/page", "new-window", "width=500,height=600"), true);
  assert.equal(isAuthPopup("https://example.com/article", "foreground-tab", ""), false);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aven-browser-persist-"));
  const data = path.join(tmp, "data");
  fs.mkdirSync(data);
  fs.writeFileSync(
    path.join(data, "aven-data.json"),
    JSON.stringify({
      projects: [{ id: "p", name: "Test", path: tmp }],
      conversations: [{ id: "c", projectId: "p", title: "Test", messages: [] }],
      settings: { context: 0, offline: false },
    }),
  );

  let loginUa = "";
  let meCookie = "";
  const web = http
    .createServer((req, res) => {
      const uaHeader = String(req.headers["user-agent"] || "");
      const cookieHeader = String(req.headers["cookie"] || "");
      if (req.url === "/icon.svg") {
        res.setHeader("content-type", "image/svg+xml");
        res.end('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#2563eb"/></svg>');
        return;
      }
      if (req.url === "/login") {
        loginUa = uaHeader;
        res.setHeader("set-cookie", "aven_auth=session_ok; Path=/; Max-Age=86400; SameSite=Lax");
        res.setHeader("content-type", "text/html");
        res.end('<link rel="icon" href="/icon.svg"><title>Connexion OK</title><body style="background:#1e3a8a;color:#fff;font-family:sans-serif;padding:40px"><h1>Connecté</h1></body>');
        return;
      }
      if (req.url === "/me") {
        meCookie = cookieHeader;
        res.setHeader("content-type", "text/html");
        res.end(`<link rel="icon" href="/icon.svg"><title>Profil</title><pre id="cookie">${cookieHeader}</pre><pre id="ua">${uaHeader}</pre>`);
        return;
      }
      res.setHeader("content-type", "text/html");
      res.end('<link rel="icon" href="/icon.svg"><title>Accueil</title><h1>Home</h1>');
    })
    .listen(0, "127.0.0.1");
  await new Promise((r) => web.once("listening", r));
  const origin = `http://127.0.0.1:${web.address().port}`;

  let app;
  try {
    // Session 1: navigate, verify UA + favicon, bookmark with preview, set login cookie
    app = await _electron.launch({
      args: ["."],
      env: { ...process.env, AVEN_USER_DATA: data },
    });
    let page = await app.firstWindow();
    await page.getByTitle("Afficher le panneau").click();
    await page
      .getByPlaceholder("Rechercher sur le web ou saisir une URL…")
      .fill(origin + "/login");
    await page
      .getByPlaceholder("Rechercher sur le web ou saisir une URL…")
      .press("Enter");

    let bstate;
    for (let i = 0; i < 100; i++) {
      bstate = await page.evaluate(() => window.aven.browserGet());
      if (
        bstate.url.endsWith("/login") &&
        !bstate.loading &&
        bstate.tabs.some((t) => t.favicon && t.favicon.includes("icon.svg"))
      ) {
        break;
      }
      await page.waitForTimeout(100);
    }
    assert.ok(bstate.url.endsWith("/login"), "Should navigate to /login");
    assert.ok(
      bstate.tabs.some((t) => t.favicon.includes("icon.svg")),
      "Tab should capture page favicon",
    );
    assert.ok(loginUa.includes("Chrome/") && !/Electron\//i.test(loginUa) && !/AvenStudio/i.test(loginUa), `Clean Chrome UA expected, got: ${loginUa}`);

    // Wait for favicon img in tab bar
    await page.locator(".unified-tab.browser-tab img.tab-favicon").first().waitFor({ timeout: 5000 });

    // Bookmark the active page via the star button in address bar
    await page.getByLabel("Ajouter aux favoris").click();
    await page.getByLabel("Retirer des favoris").waitFor({ timeout: 5000 });

    const bookmarks1 = await page.evaluate(() => window.aven.bookmarksList());
    assert.equal(bookmarks1.length, 1, "Bookmark should be saved");
    assert.ok(bookmarks1[0].url.endsWith("/login"), "Bookmark URL should match");
    assert.ok(
      bookmarks1[0].preview && bookmarks1[0].preview.startsWith("data:image/jpeg;base64,"),
      "Bookmark should include captured JPEG preview",
    );

    // Open Launchpad and verify favorite card with preview image is visible
    await page.getByTitle("Nouvel onglet").click();
    await page.locator(".bookmark-card img.bookmark-preview-img").first().waitFor({ timeout: 5000 });

    // Allow debounced tab save & cookie flush to settle, then close app completely
    await page.waitForTimeout(600);
    await app.close();
    app = null;

    // Session 2: relaunch Electron with same AVEN_USER_DATA and verify full persistence
    app = await _electron.launch({
      args: ["."],
      env: { ...process.env, AVEN_USER_DATA: data },
    });
    page = await app.firstWindow();

    // Verify bookmark + preview survived restart
    const bookmarks2 = await page.evaluate(() => window.aven.bookmarksList());
    assert.equal(bookmarks2.length, 1, "Bookmark must persist across restarts");
    assert.ok(
      bookmarks2[0].preview && bookmarks2[0].preview.startsWith("data:image/jpeg;base64,"),
      "Bookmark preview must persist across restarts",
    );

    // Verify open tab survived restart
    const restoredState = await page.evaluate(() => window.aven.browserGet());
    assert.ok(
      restoredState.tabs.some((t) => t.url.endsWith("/login")),
      "Open browser tab should be restored after restart",
    );

    // Navigate to /me and confirm cookie from Session 1 is still sent!
    meCookie = "";
    await page.evaluate((u) => window.aven.navigate(u), origin + "/me");
    for (let i = 0; i < 60; i++) {
      if (meCookie.includes("aven_auth=session_ok")) break;
      await page.waitForTimeout(100);
    }
    assert.ok(
      meCookie.includes("aven_auth=session_ok"),
      `Login cookie must persist across restart, got: "${meCookie}"`,
    );

    console.log("Favicons, favoris avec aperçu, UA Chrome propre, onglets et persistance de session vérifiés !");
  } finally {
    if (app) await app.close();
    web.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
