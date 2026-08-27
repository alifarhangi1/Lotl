/**
 * Dedicated, CDP-controlled Chrome window for the garage
 * (SPEC-global-install-autofocus.md).
 *
 * Zero npm dependencies: Node's built-in fetch + WebSocket speak the Chrome
 * DevTools Protocol directly — the same protocol Puppeteer uses, without
 * taking Puppeteer as a dependency. Launches Chrome with its own throwaway
 * profile so it's a window Lotl holds a direct handle to, not a tab hunted
 * for among the user's regular browsing.
 *
 * Every failure here is silent — the caller falls back to opening the URL
 * in the default browser instead. This is a nice-to-have, not the pipeline.
 */

const { spawn } = require("node:child_process");
const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs");

const CDP_PORT = 9223;
const PROFILE_DIR = path.join(os.tmpdir(), "lotl-chrome-profile");

const CHROME_CANDIDATES = {
  darwin: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ],
  linux: ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"],
  win32: [
    path.join(process.env["ProgramFiles"] || "C:\\Program Files", "Google\\Chrome\\Application\\chrome.exe"),
    path.join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "Google\\Chrome\\Application\\chrome.exe"),
  ],
};

// Absolute candidates are checked on disk; bare names (Linux) are left for
// spawn() to resolve against PATH — if missing, spawn fails and is caught.
function findChrome() {
  const list = CHROME_CANDIDATES[process.platform] || [];
  for (const p of list) {
    if (!path.isAbsolute(p) || fs.existsSync(p)) return p;
  }
  return null;
}

async function waitForCdp(timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
      if (res.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

// Connects to whatever's on CDP_PORT right now and returns a controller for
// its garage page target, or null. Shared by both "just spawned Chrome, give
// it time to boot" and "check if a window from an earlier launch is still
// up" — they differ only in how long it's worth waiting.
async function connectController(waitMs) {
  if (!(await waitForCdp(waitMs))) return null;

  const targets = await fetch(`http://127.0.0.1:${CDP_PORT}/json`).then((r) => r.json());
  const page = targets.find((t) => t.type === "page" && t.url.includes("127.0.0.1:4321"))
    || targets.find((t) => t.type === "page");
  if (!page || !page.webSocketDebuggerUrl) return null;

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", () => reject(new Error("CDP socket error")), { once: true });
  });

  let cmdId = 0;
  // Pin the page's prefers-color-scheme to dark too — belt-and-suspenders
  // alongside --force-dark-mode at launch, and covers Chrome's own UI pages
  // (e.g. a blank/error page) rendering light before the garage loads.
  try {
    ws.send(
      JSON.stringify({
        id: ++cmdId,
        method: "Emulation.setEmulatedMedia",
        params: { features: [{ name: "prefers-color-scheme", value: "dark" }] },
      })
    );
  } catch {}

  return {
    bringToFront() {
      try {
        ws.send(JSON.stringify({ id: ++cmdId, method: "Page.bringToFront" }));
      } catch {}
    },
  };
}

// Spawns a fresh dedicated Chrome window and returns { bringToFront() }, or
// null if Chrome couldn't be launched/controlled.
async function launchGarageWindow(url) {
  const chromePath = findChrome();
  if (!chromePath) return null;

  try {
    fs.mkdirSync(PROFILE_DIR, { recursive: true });
    spawn(
      chromePath,
      [
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${PROFILE_DIR}`,
        "--no-first-run",
        "--no-default-browser-check",
        // Force Chrome's own UI (omnibox, frame) into dark mode regardless of
        // the OS theme — matches the garage's always-dark page so the window
        // doesn't have a bright frame around a dark room.
        "--force-dark-mode",
        "--enable-features=WebUIDarkMode",
        "--new-window",
        url,
      ],
      { stdio: "ignore", detached: true }
    ).unref();

    return await connectController(5000); // give a fresh launch real time to boot
  } catch {
    return null;
  }
}

// Reconnects to a dedicated window left over from an earlier `lotl` launch
// (same CDP_PORT), without spawning a new Chrome process. Returns null fast
// if nothing's there — e.g. the user closed that window already.
async function connectToExistingWindow() {
  try {
    return await connectController(500);
  } catch {
    return null;
  }
}

module.exports = { launchGarageWindow, connectToExistingWindow };
