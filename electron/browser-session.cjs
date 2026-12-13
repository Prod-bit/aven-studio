const fs = require("node:fs/promises");
const path = require("node:path");

const BROWSER_PARTITION = "persist:aven-browser";

const ALLOWED_BROWSER_PERMISSIONS = new Set([
  "storage-access",
  "top-level-storage-access",
  "clipboard-sanitized-write",
  "fullscreen",
  "pointerLock",
]);

const AUTH_HOST_PATTERNS = [
  /(^|\.)accounts\.google\.com$/i,
  /(^|\.)accounts\.youtube\.com$/i,
  /(^|\.)appleid\.apple\.com$/i,
  /(^|\.)login\.microsoftonline\.com$/i,
  /(^|\.)login\.live\.com$/i,
  /(^|\.)github\.com$/i,
  /(^|\.)auth0\.com$/i,
  /(^|\.)clerk\.accounts\.dev$/i,
  /(^|\.)clerk\.com$/i,
  /(^|\.)okta\.com$/i,
  /(^|\.)firebaseapp\.com$/i,
  /(^|\.)discord\.com$/i,
  /(^|\.)slack\.com$/i,
  /(^|\.)notion\.so$/i,
];

const AUTH_PATH_PATTERN =
  /\/(oauth|oauth2|authorize|signin|sign-in|login|log-in|sso|auth|__\/auth)(\/|\?|$)/i;

function buildChromeUserAgent(rawUa = "") {
  const base = String(rawUa || "");
  if (!base) {
    const chromeVer = process.versions?.chrome || "136.0.0.0";
    const platform =
      process.platform === "darwin"
        ? "Macintosh; Intel Mac OS X 10_15_7"
        : process.platform === "win32"
          ? "Windows NT 10.0; Win64; x64"
          : "X11; Linux x86_64";
    return `Mozilla/5.0 (${platform}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVer} Safari/537.36`;
  }
  const cleaned = base
    .replace(/\s*Electron\/[^\s]+/gi, "")
    .replace(/\s*Aven[\s-]*Studio\/[^\s]+/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned || buildChromeUserAgent("");
}

function isAuthPopup(url, disposition = "", features = "") {
  if (disposition === "new-window") return true;
  if (/(^|,|\s)(width|height|popup)\s*=/i.test(String(features || ""))) {
    return true;
  }
  return false;
}

function isFullGoogleAppUrl(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return /^(mail|docs|drive|calendar|meet|sheets|slides|chat)\.google\.com$/.test(
      host,
    );
  } catch {
    return false;
  }
}

const configuredSessions = new WeakSet();
const flushTimers = new WeakMap();

function scheduleCookieFlush(ses) {
  if (!ses?.cookies?.flushStore) return;
  const existing = flushTimers.get(ses);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    flushTimers.delete(ses);
    ses.cookies.flushStore().catch(() => {});
  }, 1000);
  if (typeof timer.unref === "function") timer.unref();
  flushTimers.set(ses, timer);
}

function configureBrowserSession(ses, fallbackUa = "") {
  if (!ses) return "";
  const chromeUa = buildChromeUserAgent(fallbackUa || ses.getUserAgent?.() || "");
  if (configuredSessions.has(ses)) return chromeUa;
  configuredSessions.add(ses);

  try {
    ses.setUserAgent(chromeUa);
  } catch {}

  try {
    ses.webRequest.onBeforeSendHeaders((details, callback) => {
      const headers = { ...details.requestHeaders };
      let set = false;
      for (const k of Object.keys(headers)) {
        if (k.toLowerCase() === "user-agent") {
          headers[k] = chromeUa;
          set = true;
        }
      }
      if (!set) headers["User-Agent"] = chromeUa;
      callback({ requestHeaders: headers });
    });
  } catch {}

  try {
    ses.setPermissionRequestHandler((_wc, permission, callback) => {
      callback(ALLOWED_BROWSER_PERMISSIONS.has(permission));
    });
  } catch {}

  try {
    ses.setPermissionCheckHandler((_wc, permission) => {
      return ALLOWED_BROWSER_PERMISSIONS.has(permission);
    });
  } catch {}

  try {
    ses.cookies.on("changed", () => scheduleCookieFlush(ses));
  } catch {}

  return chromeUa;
}

async function flushBrowserSession(ses) {
  if (!ses) return;
  const existing = flushTimers.get(ses);
  if (existing) {
    clearTimeout(existing);
    flushTimers.delete(ses);
  }
  try {
    await ses.cookies.flushStore();
  } catch {}
}

function previewDir(userDataPath) {
  return path.join(userDataPath, "bookmark-previews");
}

function normalizeBookmarkUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) throw Error("Adresse requise.");
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  let u;
  try {
    u = new URL(withProto);
  } catch {
    throw Error("Adresse invalide.");
  }
  if (!["http:", "https:"].includes(u.protocol)) {
    throw Error("Seules les adresses HTTP et HTTPS sont autorisées.");
  }
  return u.href;
}

function fallbackFavicon(url) {
  try {
    const u = new URL(url);
    return `${u.origin}/favicon.ico`;
  } catch {
    return "";
  }
}

async function readBookmarkPreview(userDataPath, previewFile) {
  if (!previewFile) return "";
  try {
    const full = path.join(previewDir(userDataPath), path.basename(previewFile));
    const buf = await fs.readFile(full);
    return `data:image/jpeg;base64,${buf.toString("base64")}`;
  } catch {
    return "";
  }
}

async function saveBookmarkPreview(userDataPath, id, jpegBuffer) {
  if (!jpegBuffer || !jpegBuffer.length) return "";
  const dir = previewDir(userDataPath);
  await fs.mkdir(dir, { recursive: true });
  const file = `${id}.jpg`;
  await fs.writeFile(path.join(dir, file), jpegBuffer);
  return file;
}

async function deleteBookmarkPreview(userDataPath, previewFile) {
  if (!previewFile) return;
  try {
    await fs.unlink(path.join(previewDir(userDataPath), path.basename(previewFile)));
  } catch {}
}

async function captureTabPreview(webContents) {
  if (!webContents || webContents.isDestroyed()) return null;
  try {
    const img = await webContents.capturePage();
    if (!img || img.isEmpty()) return null;
    const size = img.getSize();
    if (!size.width || !size.height) return null;
    // Crop top 16:10 region if the page is taller than 16:10 so thumbnails look crisp
    const targetRatio = 16 / 10;
    let cropped = img;
    const currentRatio = size.width / size.height;
    if (currentRatio < targetRatio) {
      const cropHeight = Math.max(1, Math.round(size.width / targetRatio));
      if (cropHeight < size.height) {
        cropped = img.crop({ x: 0, y: 0, width: size.width, height: cropHeight });
      }
    }
    const resized =
      cropped.getSize().width > 440
        ? cropped.resize({ width: 440, quality: "good" })
        : cropped;
    return resized.toJPEG(74);
  } catch {
    return null;
  }
}

module.exports = {
  BROWSER_PARTITION,
  buildChromeUserAgent,
  isAuthPopup,
  isFullGoogleAppUrl,
  configureBrowserSession,
  flushBrowserSession,
  normalizeBookmarkUrl,
  fallbackFavicon,
  readBookmarkPreview,
  saveBookmarkPreview,
  deleteBookmarkPreview,
  captureTabPreview,
};
