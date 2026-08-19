# Lotl — System Design

What Lotl is, how its pieces fit together, and where everything lives on
disk. Written against the codebase as of 2026-08-04 (post SPEC-v0.4.md).
For product direction see `ROADMAP.md`; for the history of *why* things are
shaped this way, see the `SPEC-v0.*.md` files.

## One paragraph

A little creature lives in a garage next to your terminal. Every time
Claude Code finishes a turn, a hook tells a small local server, which mines
that turn's transcript for one teachable concept, asks Haiku to write a
tiny quiz about it, and pushes it to the garage over SSE — one lesson per
turn, under 90 seconds, in the voice of "Claude did X to your Y." Nothing
leaves your machine except the Haiku call itself, made with your own API
key.

## Components

```
Claude Code session
   │  Stop event fires every turn (not just session end)
   ▼
hook/lotl-hook.js            ~30 lines, relays event JSON, never blocks
   │  POST /session-ended  { session_id, transcript_path, cwd }
   ▼
server/index.js              long-running Node process, localhost:4321
   │  mines transcript → Haiku (BYOK) → SQLite → SSE
   ▼
app/  (Garage UI)             React + Vite, one long-lived browser tab
```

Three processes, none of which need to know about the others' internals —
the hook only speaks HTTP to the server, the server only speaks SSE/HTTP to
the garage. Killing any one of them degrades gracefully: no hook → no new
lessons but Claude Code is unaffected; no server → hook fails silently
(2s timeout, exit 0 always); no garage tab → server holds off on API spend
entirely (see "listener gate" below).

## 1. The hook (`hook/lotl-hook.js`)

Registered as a `Stop` hook in `~/.claude/settings.json` (global, not
per-project — see "why global" below). Fires every time Claude Code
finishes a turn and hands control back to the user, which can be many
times within one continuous session, not just once at the end.

Job: read the event JSON Claude Code passes on stdin, relay
`{session_id, transcript_path, cwd, hook_event_name, received_at}` to
`POST http://127.0.0.1:4321/session-ended`, exit 0. Always exits 0, even on
malformed input or a server that isn't running — the hook must never
interfere with or slow down the user's actual Claude Code session. 2-second
fetch timeout enforces that.

All real work happens server-side, on purpose: hooks are expected to return
fast, and mining a transcript + calling an LLM is too slow and too
network-fragile to do inline in something Claude Code is waiting on.

**Why the hook is global, not per-project:** it's registered once in the
user's home-directory settings, so it fires for *every* Claude Code
session on the machine regardless of which project's `cwd` you're in. The
"project" a lesson is attributed to is computed fresh per turn
(`path.basename(cwd)`), not baked into any config.

## 2. The server (`server/index.js`)

Single-file Node process, zero npm dependencies on purpose
(`node server/index.js` just runs — SQLite comes from `node:sqlite`,
requires Node 22.5+). Binds `127.0.0.1` only; nothing on the network can
reach it.

### Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | liveness check |
| GET | `/status` | key state + `allTimeCostUsd`, for the garage's initial load |
| GET | `/events` | SSE stream — the garage's ear. Sends `hello` on connect, then `status`/`lesson` pushes |
| POST | `/setup-seen` | marks the first-run setup panel as shown (persisted in `config.json`, never re-shown) |
| POST | `/answer` | fire-and-forget: records whether a lesson's question was answered correctly |
| POST | `/session-ended` | the hook's one call — triggers `processSession()` in the background, responds `200` immediately |

### The pipeline (`processSession`, per `Stop` event)

1. **Listener gate.** If no garage tab is connected via SSE, stop
   immediately — no transcript read, no API call, no spend. The cursor
   (see next) is left untouched, so this turn's work is picked up whenever
   someone reopens the tab.
2. **Per-turn mining cursor.** `Stop` fires every turn, not once per
   session, so the server tracks how many transcript steps it has already
   considered per `session_id` (`session_progress` table). Each firing only
   looks at steps *since* the last one it mined — this is what makes a
   lesson be about the turn that just finished, not the whole session.
   The cursor advances after every firing that had a listener, whether or
   not it produced a lesson (not-worthy turns and failed generations still
   advance it) — the one exception is a listener disconnecting mid-generation,
   which leaves the cursor in place so that work gets retried.
3. **Worthiness check.** At least one `Edit` or `Write` tool call in the
   new steps. Chat-only or pure-`Bash` turns are marked seen and skipped —
   no lesson, no API call.
4. **Excerpt build.** `extractSteps()` parses the transcript JSONL for
   `Edit`/`Write`/`Bash` tool_use blocks plus the assistant reasoning
   immediately preceding each one. `buildExcerpt()` renders them as
   markdown-ish diffs/commands, capped at `EXCERPT_MAX_CHARS` (~32k chars,
   keeps the most recent steps if over cap), and `redactSecrets()` strips
   anything that looks like an API key or a `KEY=`/`TOKEN=` line before it
   ever reaches Haiku, the database, or a lesson JSON blob.
5. **Generation.** `generateLesson()` calls Haiku 4.5 (BYOK — the user's
   own key) with a system prompt asking for one concept, one hook line, one
   quiz question, and a next-prompt suggestion, as strict JSON. One retry
   with a stricter reminder if the first response isn't valid JSON; token
   usage is summed across both attempts regardless of outcome, since both
   are real, billed spend.
6. **Storage + broadcast.** On success: insert into `lessons`, broadcast a
   `{type: "lesson", lesson, usage}` SSE message. If the listener vanished
   mid-generation, the lesson is dropped entirely (no queueing — ephemeral
   by design), though the API spend that already happened is still recorded.

### Data model (`~/.lotl/lotl.db`, SQLite)

```sql
lessons          (id, created_at, project, concept, lesson_json,
                   answered, answered_correct)
session_progress (session_id PK, steps_mined, updated_at)
api_usage        (id, created_at, session_id, input_tokens, output_tokens)
```

`lessons.lesson_json` holds the full raw Haiku response (concept, hook_line,
question, options, correct_index, correct_reveal, wrong_reveal,
prompt_suggestion) — `concept` is also pulled into its own column so
`recentConceptsStmt` can feed the last N concepts back into the prompt as
"don't repeat these," avoiding stale/duplicate lessons. `session_progress`
and `api_usage` exist purely to support per-turn mining and spend tracking
(SPEC-v0.4.md) — neither is read by the garage UI directly; both feed
server-computed values (`allTimeCostUsd`, mining scope) that the UI just
displays or benefits from.

### Key management

Precedence: `ANTHROPIC_API_KEY` env var, then `~/.lotl/.env`. The file is
polled every ~3s (`checkEnvFile`) — not `fs.watch`, for editor-save
robustness — so adding or fixing a key never requires a server restart.
On every change, the key is validated with a free `count_tokens` call
(cheapest possible real auth check); a definitive 401/403 sets
`keyRejected`, network/5xx failures are treated as "unknown, benefit of the
doubt" so a flaky connection never punishes a good key. `keyRejected` also
gets set opportunistically by `callHaiku()` itself if a real generation
call ever 401s/403s, and cleared on any subsequent success.

**The key is deliberately global** (`~/.lotl/.env`, not any project's own
`.env`), the same pattern as `~/.npm` or `~/.aws/credentials` — a config
folder named after the tool, unrelated to whatever project you happen to
be running Claude Code in. One key unlocks real lessons for every project
on the machine, forever; there's no per-repo re-onboarding.

### Cost accounting (SPEC-v0.4.md)

Haiku 4.5 pricing is hardcoded (`HAIKU_INPUT_PER_MTOK`/`_OUTPUT_`, update if
rates change). Every `generateLesson()` call that gets a real API response
writes one `api_usage` row — win or lose, since a failed-JSON retry still
costs real tokens. Auth failures and network errors never reach that point,
so nothing is logged for those (correctly — nothing was billed). All-time
cost is `SUM(...)` over that table, served on `/status` and on the SSE
`hello`/`status` handshake. Per-lesson cost rides along on the `lesson`
broadcast so the garage can show a running "this tab" total without any
extra server round-trip.

## 3. The garage (`app/`)

React 18 + Vite 6, single page, one component (`Garage.jsx`) plus a canvas
sprite engine (`creature.js`, ~630 lines) and a Tone.js-based sound module
(`audio.js`). No routing, no state library — `useState`/`useRef` and one
`useEffect` holding the SSE connection.

### Server connection

One `EventSource` to `/events`, opened once on mount. `EventSource`
auto-reconnects on drop, and the server re-sends `hello` (full state) on
every reconnect — this is how a key added while the tab was closed, or a
server restart, gets picked up without a page reload. Message types:

- `hello` / `status` → key state (`keyed`, `keyRejected`, `setupShown`) and
  `allTimeCostUsd`.
- `lesson` → a real lesson to display, plus `usage` for that specific
  generation call.

### Lesson lifecycle (`phase` state machine)

`idle → summon → asking → reacting → linger → idle`. A lesson is
ephemeral — arriving while one is already live is dropped (`deliverLesson`
no-ops unless `phase === "idle"`); closing the tab mid-generation loses it
server-side too (see listener gate above). `answer()` posts to `/answer`
fire-and-forget, transitions to `reacting` (creature reacts, sound plays),
then auto-advances to `linger` after 2s. Dismiss (click outside, Esc after
answering, or the ▾ button) returns to `idle`.

### The padlock / setup flow

Demo mode (no valid key) shows a pulsing padlock on the workbench. Clicking
it opens a setup panel with two copy-able paths: manual (`~/.lotl/.env` +
the `ANTHROPIC_API_KEY=` line) or an AI-assisted prompt for Claude Code
that creates the file *without* asking the AI to see or type the actual key
(deliberately — chat transcripts are plaintext files Lotl itself reads,
so the key must go in the file directly, never through a conversation). A
"still nothing after 20s" nudge appears if the panel's been open a while
with no key detected, for the "pasted it but forgot to save" failure mode.
On the server detecting a valid key, `runUnlockSequence()` fires — sound,
padlock swings open, creature celebrates — and the padlock/demo pill are
gone for good (state persists server-side, not in the page).

### Usage/cost display

Hidden until the first real `lesson` SSE message with a `usage` field
arrives in that tab (never shows a bare "$0.00"). Once visible: a small
"Usage" button in the top-right header (matching the mode/fullscreen/mute
button styling) reveals a hover tooltip with this-tab spend (accumulated
client-side from SSE events, resets on refresh) and all-time spend
(seeded from `/status` on load, incremented locally as new lessons arrive),
plus a one-line disclaimer that this is Lotl's own Haiku spend, not Claude
Code's cost.

## Persistence & config, all under `~/.lotl/`

| Path | What |
|---|---|
| `.env` | `ANTHROPIC_API_KEY=...`, chmod'd to 600 on read |
| `lotl.db` | SQLite — `lessons`, `session_progress`, `api_usage` |
| `config.json` | `{setupShown: bool}` — first-run auto-open flag |

None of this lives in any project repo. It's machine-global, created by the
server on first run (`fs.mkdirSync(LOTL_DIR, {recursive: true})`).

## Failure philosophy

Stated in the `server/index.js` header comment and worth restating here
since it shapes almost every design decision above: every failure fails
**silent** toward the user — server console logs only, the garage never
sees an error state, worst case is simply "no lesson this turn." This is
why the mining cursor advances on a failed generation rather than retrying
indefinitely, why a dropped SSE connection just drops the in-flight lesson
rather than queueing it, and why the hook always exits 0.

## Known gaps (see `ROADMAP.md` for full backlog)

- One question per lesson, not 2-3 — flagged 2026-08-04, needs a
  `phase`/`answer()` redesign in `Garage.jsx` plus a schema change to
  `questions: [...]`.
- No install command yet (`npx lotl init`) — hook registration and server
  startup are still manual, per `README.md`.
- No `launchd`/service wrapper — the server has to be started by hand and
  doesn't survive a reboot.
