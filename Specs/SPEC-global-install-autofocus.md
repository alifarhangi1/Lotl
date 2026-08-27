# SPEC — Global Install + Auto-Focusing Window

Scope: how Lotl gets installed/launched, and how the garage window gets in front of the user without manual tab-switching. Does not cover the intro animation (separate spec) or the garage UI itself.

## Install & launch

**Package name is not `lotl`.** Confirmed taken on npm by an unrelated, actively maintained markdown-to-PDF tool — not available, not disputable, not worth pursuing.

Publishing under **`lotl-cli`** (decided).
- Package's `bin` field registers the command as `lotl` regardless of the package name — bin name is independent of package name, so this doesn't block the "sexy short command" goal

**Flow:**
1. One-time setup: `npm install -g <package-name>`
2. Every launch after that: bare `lotl` — works from any directory, not repo-bound like the current `node bin/lotl.js`
3. Same responsibilities as today: start server, register Stop hook if missing, launch the garage

## Garage window — dedicated Chrome window, not a tab

Currently opens as a tab in the user's normal Chrome browsing session, requiring manual navigation back to it. Replacing with a **separate, dedicated Chrome window launched and controlled via the Chrome DevTools Protocol** (the same mechanism Puppeteer uses) — this window is a first-class window Lotl holds a direct handle to, not a tab hunted for among the user's regular tabs.

**Why this over notification/badge:** solves "I forget to switch to the Lotl tab" directly — the window brings itself to front automatically, no user action required, rather than relying on the user noticing and acting on a notification.

**Why this over OS-level tab automation:** CDP gives a direct, reliable handle to Lotl's own window (`Page.bringToFront`) — no fragile hunting through arbitrary windows/tabs, no OS-specific implementation per platform, no elevated permissions (macOS Accessibility, etc.) required.

**Accepted trade-offs (confirmed, not open questions):**
- Chrome shows its "being controlled by automated test software" banner on this window — cosmetic, accepted
- Chrome/Chromium only — no Firefox/Safari support. Acceptable since this is being built for Chrome usage first
- Separate Chrome process/window rather than living in the normal tab strip — more memory overhead than a tab, accepted

## Auto-raise behavior

When a lesson is ready (Claude Code turn ends, Lotl determines something's worth teaching):

- The garage window **raises to the front visually** via CDP (`Page.bringToFront` or equivalent)
- It does **not** steal OS-level keyboard focus — the user's active keyboard input (terminal, another app, wherever they were typing) stays where it was
- This is safe because Lotl requires **mouse-only interaction** — no keyboard input is ever needed inside the garage, so there's no functional reason to grab keyboard focus, only downside (interrupting whatever the user was typing elsewhere)

## Out of scope (this spec)

- Intro animation (terminal line + browser splash) — separate spec, unaffected by this change other than now rendering inside the dedicated window instead of a tab
- Garage UI itself

## README follow-up

- [x] Add a "typical workflow" note to README's "Using it" section: `lotl` runs in a separate terminal tab/pane (or alongside Claude Code running in its own app) from wherever Claude Code is running — started once, left running in the background, not re-invoked per session or per prompt. It needs to already be running before a turn ends, since the Stop hook depends on a live server.
