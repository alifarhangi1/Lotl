#!/usr/bin/env node
/**
 * `lotl` — SPEC-launch-intro.md + SPEC-global-install-autofocus.md.
 *
 * One command: register the Stop hook if it's missing, start the server,
 * open a dedicated Chrome window on the intro, and auto-raise that window
 * whenever a lesson lands. Everything else (mining, lessons, SSE) is
 * server/index.js's job — this file only exists to make the first run feel
 * like summoning something, not running a dev server, and to make sure the
 * garage finds the user instead of the other way around.
 *
 * Works from any directory once installed globally (`npm install -g
 * lotl-cli`) — every path below is resolved from __dirname, never cwd.
 */

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawn, spawnSync } = require("node:child_process");
const { launchGarageWindow, connectToExistingWindow } = require("./chrome-window.js");

const REPO_ROOT = path.join(__dirname, "..");
const HOOK_PATH = path.join(REPO_ROOT, "hook", "lotl-hook.js");
const APP_DIR = path.join(REPO_ROOT, "app");
const APP_DIST = path.join(APP_DIR, "dist");
const SETTINGS_PATH = path.join(os.homedir(), ".claude", "settings.json");
const SERVER_URL = "http://127.0.0.1:4321";

// app/dist is gitignored (a build artifact, not source) — a fresh clone
// won't have it. Build it once here so `node bin/lotl.js` is a genuine
// single command on a first run, not "clone, then remember to build the
// garage, then run this."
function ensureAppBuilt() {
  if (fs.existsSync(path.join(APP_DIST, "index.html"))) return;
  console.log("[lotl] first run — building the garage (this happens once)");
  if (!fs.existsSync(path.join(APP_DIR, "node_modules"))) {
    const install = spawnSync("npm", ["install"], { cwd: APP_DIR, stdio: "inherit" });
    if (install.status !== 0) {
      console.log("[lotl] npm install failed — see above. Fix that, then run `lotl` again.");
      process.exit(1);
    }
  }
  const build = spawnSync("npm", ["run", "build"], { cwd: APP_DIR, stdio: "inherit" });
  if (build.status !== 0) {
    console.log("[lotl] build failed — see above. Fix that, then run `lotl` again.");
    process.exit(1);
  }
}

// Idempotent: matches on "lotl-hook.js" anywhere in the command, not the
// exact path, so re-running from a different checkout never double-registers.
function registerHookIfMissing() {
  let settings = {};
  if (fs.existsSync(SETTINGS_PATH)) {
    try {
      settings = JSON.parse(fs.readFileSync(SETTINGS_PATH, "utf8"));
    } catch {
      console.log(
        "[lotl] ~/.claude/settings.json isn't valid JSON — leaving it alone, add the Stop hook manually"
      );
      return;
    }
  }

  settings.hooks = settings.hooks || {};
  settings.hooks.Stop = settings.hooks.Stop || [];
  const alreadyRegistered = settings.hooks.Stop.some((group) =>
    (group.hooks || []).some((h) => typeof h.command === "string" && h.command.includes("lotl-hook.js"))
  );
  if (alreadyRegistered) return;

  settings.hooks.Stop.push({ hooks: [{ type: "command", command: `node ${HOOK_PATH}` }] });
  fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true });
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2) + "\n");
  console.log("[lotl] registered the Stop hook in ~/.claude/settings.json");
}

function openBrowser(url) {
  const platform = process.platform;
  const cmd = platform === "darwin" ? "open" : platform === "win32" ? "cmd" : "xdg-open";
  const args = platform === "win32" ? ["/c", "start", "", url] : [url];
  try {
    spawn(cmd, args, { stdio: "ignore", detached: true }).unref();
  } catch {
    console.log(`[lotl] open this in your browser: ${url}`);
  }
}

async function waitForHealth(timeoutMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${SERVER_URL}/health`);
      if (res.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

// One quick attempt, not a retry loop — this is "is something already
// there," not "wait for something to come up."
async function isServerRunning() {
  try {
    const res = await fetch(`${SERVER_URL}/health`, { signal: AbortSignal.timeout(300) });
    return res.ok;
  } catch {
    return false;
  }
}

async function main() {
  process.stdout.write("waking up...\n");

  // A second `lotl` while one's already running used to crash on
  // EADDRINUSE. Instead: leave the existing server alone and just bring its
  // window forward — running `lotl` again should never be a destructive or
  // even a noticeable action.
  if (await isServerRunning()) {
    console.log("[lotl] already running — bringing the garage to the front");
    const existing = await connectToExistingWindow();
    if (existing) existing.bringToFront();
    else openBrowser(`${SERVER_URL}/intro`);
    // This invocation's job is done — but an open CDP WebSocket keeps
    // Node's event loop alive forever, so it won't exit on its own. Give
    // the bringToFront send a moment to actually reach the socket, then
    // force the exit rather than leaving this process hanging.
    await new Promise((r) => setTimeout(r, 300));
    process.exit(0);
  }

  registerHookIfMissing();
  ensureAppBuilt();
  require(path.join(REPO_ROOT, "server", "index.js")); // starts listening; process stays alive on its socket

  if (!(await waitForHealth())) {
    console.log(`[lotl] server didn't come up in time — open ${SERVER_URL}/intro manually`);
    return;
  }

  // Dedicated CDP-controlled Chrome window (SPEC-global-install-autofocus.md)
  // so the garage can raise itself to the front later without hunting
  // through the user's regular tabs. Falls back to the default browser if
  // Chrome isn't found or CDP can't be reached — never blocks the launch.
  const window = await launchGarageWindow(`${SERVER_URL}/intro`);
  if (window) {
    // server/index.js runs in this same process (required above), so a
    // plain process-level event is enough to bridge "a lesson just
    // broadcast" to "raise the window" — no extra SSE client, which would
    // otherwise defeat the listener-gated cost control in processSession().
    process.on("lotl:lesson", () => window.bringToFront());
  } else {
    openBrowser(`${SERVER_URL}/intro`);
  }
}

main();
