# Lotl — Launch Command + Intro build notes

Implements `Specs/SPEC-launch-intro.md`: `npx lotl` / `lotl` as a single
command, with a one-time browser intro before the garage.

## CLI (`bin/lotl.js`, new; `package.json`, new — root `bin` entry)

Zero dependencies, matching `server/index.js`'s philosophy:

- Prints `waking up...` immediately (spec: no ASCII art, no animation in the
  terminal — just the line).
- `registerHookIfMissing()` — reads `~/.claude/settings.json`, appends a new
  `Stop` hook group pointing at `hook/lotl-hook.js` only if no existing
  command already contains `lotl-hook.js` (substring match, so it stays
  idempotent across checkouts at different paths). Existing `Stop` hooks
  (e.g. a sound-effect command) are left untouched — it only pushes a new
  group, never rewrites others. Bails out without writing anything if the
  file exists but isn't valid JSON.
- Requires `server/index.js` in-process (starts listening on `:4321`), then
  polls `GET /health` (100ms, 5s cap) before opening the browser — avoids a
  race where `open` fires before the server's listening.
- Opens `http://127.0.0.1:4321/intro` via `open` (macOS) / `xdg-open`
  (Linux) / `start` (Windows); falls back to printing the URL if spawning
  the opener fails.
- `package.json` ships `private: true` — publishing to npm is a separate,
  explicit step, not done here.

## Server (`server/index.js`)

Two additions, both scoped tightly so the existing dev workflow (`node
server/index.js` + `vite dev` on its own port) is untouched:

- **`GET /intro-status`** — in-memory `introConsumed` flag, not persisted.
  First caller in the process gets `{eligible:true}` and flips it for
  everyone else — any tab, any refresh, for the lifetime of that server
  process. This is what makes "once per launch" hold even though the intro
  is a real route a user could revisit or reload.
- **Static file serving** — new `serveStatic()`, called as the final
  fallback before the 404. Serves `app/dist` when present (built via `npm
  run build`); routes without a file extension (`/`, `/intro`) fall back to
  `index.html` for client-side routing. When `app/dist` doesn't exist —
  the normal case when running from source — this is a no-op and behavior
  is identical to before.

## Garage (`app/src`)

- **`Intro.jsx`** (new) — the animation. Head (`head_bob_neutral` /
  `head_bob_up`) and eyes (`eyes_forward` / `eyes_left` / `eyes_right`) are
  separate absolutely-positioned `<img>` layers on independent
  `setInterval` timers (600ms bob, 550ms eye-look), matching the "layered
  frames, not combined" constraint in the spec. A 3s `setTimeout`
  (`INTRO_FILL_MS`, exported so it can't drift from the CSS) calls
  `onDone`. Not skippable — no click/key handlers at all.
- **`IntroAnimation/`** (new, under `app/src/`) — the 5 sprite PNGs, copied
  from `design/sprites/IntroAnimation/` (the pre-scaled 96×44 versions, not
  the 1× source). Vite bundles them as hashed assets.
- **`main.jsx`** (rewritten) — `Root` component does the routing: reads
  `window.location.pathname` once, and only for `/intro` does it ask the
  server `GET /intro-status` before deciding what to render (`/` renders
  `Garage` synchronously, no round-trip). If eligible, renders `Intro`;
  `onDone` does `history.replaceState(null, "", "/")` and swaps to
  `Garage`. `Garage.jsx` itself is untouched, per the spec's scope note.
- **`styles.css`** — new `.intro*` rules: headline in the existing amber
  accent (`#e8b87a`), progress fill in the existing cream (`#ead7b5`),
  track/border colors reused from the setup-panel palette. Pure CSS
  `@keyframes` for the fill, decorative only.

## Verification

- `cd app && npm run build` — clean build, no errors.
- Killed the running dev server, relaunched via `node bin/lotl.js`:
  `waking up...` printed instantly, hook check ran (already registered on
  this machine — confirmed no duplicate group added), server came up,
  `open` fired and a real browser tab landed on `/intro`.
- `GET /intro-status` twice in a row → `{eligible:true}` then
  `{eligible:false}` — confirmed via curl against a fresh process.
- Loaded `/intro` directly in a controlled tab (fresh server restart):
  headline, composited bobbing head + cycling eyes, filling progress bar
  all rendered correctly (screenshot-verified); resolved to the garage
  after ~3s with the URL correctly swapped to `/`.
- Re-navigated to `/intro` in the same tab, same server process → garage
  rendered immediately, animation did not replay (screenshot-verified).
- No console errors on either page.

## Out of scope (per spec, not done here)

ASCII/creature art in the terminal, garage UI changes, tray/menu-bar icon,
license gating, pegboard mechanic. Publishing the package to npm — the CLI
and `package.json` are ready for it, but that's an explicit, separate step.
