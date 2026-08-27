# Lotl — Global Install + Auto-Focusing Window build notes

Implements `Specs/SPEC-global-install-autofocus.md`.

## Install & launch (`package.json`)

- Renamed the package `lotl` → **`lotl-cli`** (`lotl` is taken on npm by an
  unrelated tool). The `bin` field still registers the command itself as
  `lotl` — package name and bin name are independent, so the short command
  is untouched.
- Added `files` (`bin`, `server`, `hook`, `app/dist`) so a published tarball
  ships only what a global install needs — not `app/src`, docs, or design
  assets.
- Added `prepublishOnly`: `npm --prefix app install && npm --prefix app run
  build`, so the published package always carries a fresh, prebuilt
  `app/dist` and an end user never needs Vite/React devDependencies on
  their machine just to run `lotl`.
- `bin/lotl.js` already resolved every path from `__dirname`, never `cwd` —
  no changes needed there for "works from any directory."
- Still `private: true`. Publishing to the npm registry is a separate,
  explicit, irreversible action — not taken here.

## Dedicated Chrome window (`bin/chrome-window.js`, new)

Zero npm dependencies, matching the rest of the CLI: speaks the Chrome
DevTools Protocol directly using Node's built-in `fetch` and global
`WebSocket` (both available without flags on the Node 22.5+ this project
already requires) instead of taking Puppeteer as a dependency.

- `findChrome()` — checks standard install paths per platform (macOS:
  `Google Chrome.app` / `Chromium.app`; Windows: Program Files); on Linux,
  hands a bare command name to `spawn` and lets PATH resolution do the work.
- `launchGarageWindow(url)` — spawns Chrome with `--remote-debugging-port`,
  a throwaway `--user-data-dir` under the OS temp dir (so it's a clean,
  isolated window, not the user's regular profile/tabs), `--new-window`,
  and the intro URL. Polls `/json/version` on the debugging port until
  Chrome's CDP HTTP server answers, then reads `/json` to find the actual
  page target (filtered to `type === "page"` whose URL matches ours — a
  fresh profile still spins up extra `browser_ui` targets like the omnibox
  popup, which aren't the window we want) and opens a WebSocket to its
  `webSocketDebuggerUrl`.
- Returns `{ bringToFront() }`, which sends `Page.bringToFront` over that
  socket. Every step — Chrome missing, CDP never comes up, socket errors —
  fails silently and returns `null`; `bin/lotl.js` falls back to the old
  `open`-in-default-browser behavior in that case, so a missing Chrome
  install degrades the experience rather than breaking the launch.

## Auto-raise wiring (`bin/lotl.js`, `server/index.js`)

`bin/lotl.js` still `require()`s `server/index.js` into the same process
(unchanged from the launch-intro build), which made the bridge simple:
`server/index.js` now calls a bare `process.emit("lotl:lesson")` right
after it broadcasts a generated lesson over SSE. `bin/lotl.js` attaches
`process.on("lotl:lesson", () => window.bringToFront())` once the CDP
window is up.

This deliberately isn't a second SSE client — `processSession()`'s
listener-gate (`sseClients.size === 0` → skip, no API spend) is exactly
the thing that makes this safe to hook into: the event only ever fires
after a lesson has genuinely broadcast to a real listener, so wiring the
launcher in this way can't itself keep the pipeline "always listening" and
defeat that cost control. Running `node server/index.js` directly (no
`bin/lotl.js`) is unaffected — `process.emit` with no listener is a no-op.

`Page.bringToFront` does not request OS keyboard focus — it's a
Chrome-internal "raise this tab/window" command, not a focus-steal call —
so whatever the user was typing elsewhere is left alone. Lotl has no
keyboard-driven interactions in the garage, so there's nothing to receive
focus even if it were stolen.

## Verification

- `npm link` (stands in for a real global install without touching the
  npm registry) → `lotl` resolves to `bin/lotl.js`; ran it from `/tmp` and
  confirmed the server started, the hook check ran (already registered,
  correctly skipped), and every path resolved correctly from a directory
  outside the repo.
- Confirmed via `ps` that Chrome launched with the expected flags
  (`--remote-debugging-port=9223`, isolated `--user-data-dir`) and that
  `/json` on the debugging port lists exactly one real `page` target at
  the intro URL among the incidental `browser_ui` targets.
- Isolated test of `chrome-window.js`: connected, sent `Page.bringToFront`
  by hand over the raw WebSocket, confirmed a clean CDP success reply
  (`{"id":99,"result":{}}`) — the command executes correctly.
- Cleaned up the throwaway Chrome profile dir and killed test processes
  after verification; the `npm link` itself was left in place so `lotl`
  keeps working globally going forward.

## Out of scope (per spec, not done here)

Intro animation content (separate spec, unaffected other than now
rendering inside the dedicated window). Garage UI itself. Actually
publishing `lotl-cli` to npm.
