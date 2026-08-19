# Lotl v0.3 — "Real Lessons" build notes

Implements `SPEC-v0.3.md`: the garage now teaches from real Claude Code
sessions. Pipeline: Stop hook → `POST /session-ended` → worthiness + listener
gates → transcript excerpt → Haiku generation (BYOK) → SQLite → SSE push →
the creature delivers it.

## Server (`server/index.js`, full rewrite)

Still **zero npm dependencies**: SQLite comes from Node's built-in
`node:sqlite` (needs Node 22.5+; the machine runs 24), and the Anthropic API
call is plain `fetch` against `POST /v1/messages` with `x-api-key` — adding
the official SDK would have meant giving the server a package.json and an
install step, which its design explicitly avoids. `ANTHROPIC_BASE_URL` is
honored like the SDKs do (used for testing against a mock).

- **Gates (§1)** — listener first (`sseClients.size === 0` → skip, no API
  spend), then worthiness (≥1 Edit/Write tool_use in the transcript;
  chat-only and pure-Bash sessions skip), then key presence. Every skip is a
  one-line server log. `/session-ended` responds to the hook immediately
  (the hook aborts at 2 s) and mines in the background.
- **Excerpt builder (§2)** — walks the transcript JSONL, collects
  Edit/Write/Bash `tool_use` blocks *with the assistant text around each*
  (same-message text, falling back to the latest earlier text). Single diffs
  over 150 lines truncate to head+tail; the assembled excerpt caps at
  ~32 000 chars (~8 k tokens), dropping oldest steps first. Project label =
  `basename(cwd)`.
- **Haiku call (§3)** — one call per lesson, `claude-haiku-4-5`, user's
  `ANTHROPIC_API_KEY`. System prompt pins the voice (playful hook, one
  question, 3 options, warm reveals, `prompt_suggestion` under ~12 words)
  and injects the avoid-list (last 20 concepts from SQLite). Parsing strips
  accidental code fences, `JSON.parse`s, validates every field + exactly 3
  options + index in range; one retry with a "return only valid JSON"
  reminder; second failure drops the lesson with only a log line.
- **SQLite (§4)** — `~/.lotl/lotl.db`, `lessons(id, created_at, project,
  concept, lesson_json, answered, answered_correct)`. Replaces
  `events.jsonl`. `POST /answer` records correctness.
- **SSE (§5)** — `GET /events` with heartbeats and CORS; on connect the
  server sends a `hello` event carrying key state, and generated lessons are
  broadcast pre-mapped to the garage's lesson shape. A listener that leaves
  mid-generation just loses the lesson (logged) — no queueing.
- **Key state (§6)** — `GET /status` + the SSE `hello` report
  `keyed`/`keyRejected`; a 401/403 from the API flips `keyRejected` and
  broadcasts it. Raw API errors never reach the garage.
- **Failure philosophy (§7)** — the whole pipeline is wrapped so every
  failure is a `console.log` and nothing else.

## Garage (`app/src`)

- **SSE client** — `EventSource` to `127.0.0.1:4321/events` (the browser's
  built-in auto-reconnect covers server restarts; each reconnect re-delivers
  `hello`, which is how adding a key + restarting the server is detected).
  A pushed lesson runs the existing full sequence — notice → travel → climb
  → ask — with the bell on arrival. If a lesson is already active, the push
  is dropped (ephemeral by principle). The manual L/bell trigger still
  serves the static shuffle-bag.
- **Prompt suggestion** — the reveal (both paths) ends with an amber
  monospace line `next time: "…"` plus a copy icon that copies the quoted
  text (icon flips to a check). Rendered only when the lesson has one, so
  static questions are unaffected.
- **Answers** — fire-and-forget `POST /answer` with the lesson id and
  correctness; failures swallowed.
- **Keyless mode** — when the server reports no key: a small matte setup
  card sits on the floor between toolbox and chest with a one-line
  explanation and a copyable `export ANTHROPIC_API_KEY=…` line; the creature
  walks over and gestures at it (new `pointAt(x)` engine API — routes down
  from any perch, talking sprite ~2.6 s, then resumes idle life); a tiny
  `· demo mode` label sits in the footer. The card is dismissable
  (localStorage, one-time); the label stays until a key is detected.
  A rejected key shows the same card with adjusted text.

The hook (`hook/lotl-hook.js`) needed no changes — it already fails silent
with exit 0 in every case, so killing the server mid-everything leaves
Claude Code sessions untouched.

## Verification

App builds clean; server tested live:

- Keyless start → `/status {keyed:false}`; garage shows setup card + demo
  label (screenshot-verified), both disappear once a keyed server connects
- `POST /session-ended` with **no garage open** → log: "no garage listening
  — skipping (no lesson, no API call)" ✓
- Chat-only transcript with a listener → "not lesson-worthy, skipping" ✓
- Worthy fake transcript against a **local mock Anthropic API** (server
  pointed at it via `ANTHROPIC_BASE_URL`, so no real key/spend): mined 3
  steps → excerpt → "generation" (mock returned fenced JSON, exercising the
  fence-stripper) → SQLite row → SSE push → **creature travelled and served
  the lesson in the browser**, sign + meta correct
- Answered correctly → celebrate + reveal + `next time:` line with working
  copy icon; server log "answer recorded · lesson #1 · correct"; DB row
  `answered=1, answered_correct=1` ✓
- Test rows cleared from the real DB afterwards; mock stopped; server left
  running keyless

Not exercised here (needs a real key / real session): an actual Haiku
generation from a genuine Claude Code session, and the invalid-key path
(logic in place — auth errors flip the card text). To go live: register the
Stop hook per the README, run `ANTHROPIC_API_KEY=… node server/index.js`,
keep a garage tab open, and finish any editing session in any project.
