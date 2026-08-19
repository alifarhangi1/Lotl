# Lotl — v0.3.1 Patch Spec: "API Key Onboarding, Terminal-Native"

## Problem + persona correction

The v0.3 demo-mode card ("export ANTHROPIC_API_KEY, then restart") is lazy —
but the fix is NOT a paste-key-into-the-UI flow. v1 users are Claude Code
users by definition: terminal-capable. The right fix is clean, exact,
no-jargon-debt instructions plus removing the restart. A paste-in-UI flow is
deferred to the Cursor-era persona (v0.5+); do not build key-receiving
endpoints in this version.

## The card (replaces v0.3 section 6's setup card)

Header: "DEMO MODE — real lessons need your Anthropic API key." One line:
"Costs pennies per lesson, billed to your own key." Link: "Get a key" →
https://console.anthropic.com/settings/keys (new tab).

Then two copy-able paths, side by side or stacked:

**Path 1 — do it yourself:**
1. "Open ~/.lotl/.env in any editor" (copy icon on the path)
2. "Add this line, then save:" → copy-able: `ANTHROPIC_API_KEY=your-key-here`
3. "Lotl notices within a few seconds — no restart."
- NEVER instruct echo/cat with the key inline (keys in shell commands land
  in shell history).

**Path 2 — have your AI do the plumbing:**
Copy-able prompt for Claude Code:
`Create ~/.lotl/.env containing the line ANTHROPIC_API_KEY= (leave the value
empty) and open the file for me to fill in.`
Muted line beneath: "Paste your key into the file, not into the chat —
chats are saved to disk." (True: transcripts are plaintext files, and Lotl
itself reads transcripts.)

Trust line (bottom of card): "Your key stays in that file on this machine
and is used only to generate your lessons."

Card is dismissable; demo mode fully usable without a key; card never
appears when a valid key exists.

## Server changes

- On start, load key from (in precedence order): ANTHROPIC_API_KEY env var,
  then ~/.lotl/.env.
- **Watch ~/.lotl/.env** (fs.watch or polling every ~3s). When a key
  appears/changes: validate with a minimal API call; on success, hot-switch
  to real lessons — SSE-notify the garage, demo label disappears, creature
  does one celebrate. No restart ever required.
- Invalid key in the file: card shows a friendly "that key didn't work"
  variant. No raw errors, demo mode unharmed.
- File should be chmod 600 when Lotl creates it (Path 2's scaffold prompt
  can't guarantee this; server fixes permissions on first successful read).

## Secret redaction in the excerpt builder (applies to v0.3 pipeline)

Discovered via this design: user transcripts will contain secrets regardless
(their .env contents, keys Claude touched mid-session). Before ANY excerpt
text goes to Haiku or into SQLite:
- Redact strings matching secret shapes: `sk-`-prefixed tokens, and values
  in `*KEY=`, `*TOKEN=`, `*SECRET=`, `*PASSWORD=` assignments → replace
  value with `[redacted]`.
- Redaction happens at excerpt-build time, so nothing downstream (prompt,
  DB, lesson JSON) ever holds a secret.

## Copy rules

- The card may say ".env file" (this audience knows or can copy blindly) but
  must not require understanding it: every step is copy-able verbatim.
- Tone: warm, brief, the creature's world. No corporate voice.

## Acceptance checklist

- [ ] Fresh user completes Path 1 with only the card + Anthropic console;
      real lessons activate within seconds of saving, no restart
- [ ] Path 2 prompt scaffolds the file via Claude Code; user pastes key in
      editor; hot-switch works identically
- [ ] Key never asked for in any Lotl UI input; no key-receiving endpoint
      exists
- [ ] Shell-history trap avoided: no instruction anywhere puts the key on a
      command line
- [ ] Env var still works and takes precedence
- [ ] Invalid key: friendly retry state; demo mode unharmed; no raw errors
- [ ] Redaction: seed a transcript with fake sk- keys and KEY= lines →
      verify excerpt, Haiku payload, and SQLite contain only [redacted]
- [ ] ~/.lotl/.env ends up mode 600 after first successful read

## Addendum: the padlock (entry point + presentation)

Replaces the static card presentation. The setup card from this spec does
NOT sit on screen; it opens only via the padlock (or the one-time first-run
moment below).

**The padlock:**
- A pixel padlock clasped on the FRONT of the workbench, dead center. Exists
  only in demo mode; removed permanently once a valid key is active.
- Deliberately prominent: the only softly glowing object besides the lamps —
  faint amber pulse, slow (~3s cycle), subtle but unmistakable in a matte
  room. Palette unchanged; light is the attention mechanism, per design law.
- Hover: one tooltip-weight line in the creature's voice, amber text, e.g.
  "real lessons are locked — click to open the workshop up." Gone on
  mouse-leave.
- Click: opens the setup panel (the two-path card from this spec). The
  creature travels to the panel and does the talking-sprite point.

**First-run discoverability insurance:** on the very first launch only, the
panel opens itself once (creature walks over, points). Dismiss → collapses
to the padlock forever. Proactive once, passive always after.

**Footer pill:** keep a tiny muted "demo mode" pill in the footer as the
conventional fallback entry (click = same panel). Secondary to the padlock.

**The unlock sequence** (fires on hot-switch when a valid key is detected):
1. Metallic unlock SFX — two-part, weight then release ("clunk-click"), the
   heaviest sound in the app but still short.
2. Padlock swings open (1–2 frames) and fades out.
3. Celebratory sting: 2–3 seconds, bright, major-key, same instrument
   palette, briefly ducking the background music. This is the ONE moment
   Lotl is allowed to be loud.
4. Creature celebrates (existing sprite) in sync with the sting.
5. Music crossfades back to the active mode; padlock and pill gone for good.
- All of it respects mute: muted = silent sequence, visuals still play.

Checklist additions:
- [ ] Padlock visibly pulses and is the eye-catch of the idle demo scene;
      squint test still ranks creature first, padlock second
- [ ] Hover tooltip appears/disappears cleanly; click opens panel with
      creature pointing
- [ ] First run auto-opens the panel exactly once, never again
- [ ] Unlock sequence plays fully on hot-switch; padlock and demo pill never
      reappear; mute suppresses all unlock audio but not visuals

## Addendum 2: persistence, bench recomposition, glow strength

**Unlock persistence (explicit):**
- The API key is GLOBAL, not per-project: one key in ~/.lotl/.env unlocks
  real lessons for every project. Never re-onboard per repo.
- Unlocked state lives SERVER-side. On every garage load, the client asks
  the server for mode (demo vs real) and renders accordingly. Closing the
  window, the browser, or rebooting never resurrects the padlock, the demo
  pill, or the first-run auto-open. First-run auto-open state also persists
  server-side (~/.lotl/config or db flag), not in the page.

**Bench recomposition (re-asserting v0.2.1 §1, currently NOT applied in the
build — see 2026-07-19 23:41 screenshot: bench sits off-left by the ladder):**
- Workbench moves to TRUE horizontal center of the scene.
- Workbench gets BIGGER: ~1.4x current width, proportionally taller. It is
  the heart of the room and should read like it.
- Ladder, chest, and waypoints re-anchor to the new bench position.

**Padlock glow (strengthened from "faint pulse"):**
- Oscillating glow: brightness/glow radius cycles smoothly (sine) between a
  clearly visible amber peak and a dim trough, ~2.5–3s per cycle. At peak it
  should be impossible to miss on first look; at trough still present.
- Amber only. The oscillation is the curiosity spike — it must read as
  "this is interactive," not as an error or alert.
- Squint-test order amended: creature first, padlock peak second, lamps
  third.

Checklist additions:
- [ ] Close/reopen window, restart browser, restart server: unlocked stays
      unlocked; padlock, pill, and first-run auto-open never return
- [ ] One key unlocks all projects; switching cwd/project requires nothing
- [ ] Bench is centered and enlarged per above; screenshot comparison
      against 2026-07-19 23:41 reference shows the recomposition
- [ ] Padlock glow visibly oscillates; peak is unmissable; squint order holds
