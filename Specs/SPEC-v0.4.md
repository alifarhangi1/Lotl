# Lotl — v0.4 Spec: "Per-Turn Memory + Spend Visibility"

## Problem

Two gaps found while first wiring up the real pipeline (SPEC-v0.3.1's `Stop`
hook, tested end-to-end 2026-08-04):

1. **No session memory.** `Stop` fires every time Claude Code finishes a
   turn and hands control back to the user — not just once, at the end of a
   long-running session. The server currently re-reads the *entire*
   transcript on every firing and re-mines it from scratch, so one
   multi-turn session can generate repeated, overlapping (and repeatedly
   billed) lessons about work it already covered.
2. **No spend visibility.** `callHaiku()` discards the API's `usage` field
   entirely. There is no record anywhere of how many tokens Lotl has spent,
   in a session or ever, so the user has no way to sanity-check the "costs
   pennies per lesson" claim from the setup card.

## Intended workflow (drives the design below)

Prompt Claude Code → Claude Code works and goes idle → **that turn's** lesson
appears in the garage → user answers it while reading Claude Code's response
→ user prompts again. A lesson is about the turn that just finished, not the
session-so-far. This is why mining is scoped per-turn, not per-session.

## 1. Per-turn incremental mining

**New table**, `~/.lotl/lotl.db`:

```sql
CREATE TABLE IF NOT EXISTS session_progress (
  session_id TEXT PRIMARY KEY,
  steps_mined INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT NOT NULL
)
```

`steps_mined` is a count into the array `extractSteps()` already returns —
not a byte offset. `extractSteps()` keeps parsing the whole transcript file
(cheap; it's just a read + JSONL parse) but the pipeline now slices off
everything before `steps_mined` before doing anything else:

```
allSteps  = extractSteps(transcript_path)
newSteps  = allSteps.slice(stepsMinedFor(session_id))
```

Everything downstream — the worthiness check (`newSteps.some(Edit|Write)`)
and `buildExcerpt()` — operates on `newSteps` only, never the full history.
This is what makes a lesson be "about this turn," and it also means the
excerpt is naturally small most of the time (`EXCERPT_MAX_CHARS` stays as a
safety cap for one unusually large turn, not the common case).

**Cursor advance rules**, checked in this order on every `Stop`:

- **No garage listener connected** → don't advance. Per the existing
  listener-check-first logic, no API call happens at all in this case,
  and the work is still genuinely unseen — it should be picked up whenever
  someone reopens the tab, even if that means one catch-up lesson spans
  several turns.
- **Listener connected, but `newSteps` isn't worthy** (no Edit/Write) →
  advance anyway. A Bash-only turn is "seen" so it doesn't linger and pad
  the excerpt for the next real turn.
- **Listener connected, worthy, generation fails** (bad JSON twice, API
  error) → advance anyway. Matches the codebase's existing fail-silent
  philosophy (`server/index.js` header comment) — a rare hiccup costs one
  missed lesson, not a growing, repeatedly-billed backlog.
- **Listener connected, worthy, lesson generated** → advance to
  `allSteps.length` after the insert (existing SSE-drop-if-no-listener
  behavior at generation time is unchanged; if the listener disappears
  mid-generation the cursor should NOT advance, so that work is retried
  next time someone's watching).

First-ever `Stop` for a session_id with no `session_progress` row: treat as
`steps_mined = 0` (upsert creates the row). If the hook gets registered
partway through an already-long-running session, that first `Stop` will
legitimately mine everything since session start as "new" — expected, and
still bounded by `EXCERPT_MAX_CHARS`.

`avoidConcepts` (recently-covered concepts, global across all lessons via
`recentConceptsStmt`) is unchanged — still useful to avoid repeating a
concept across turns/sessions, orthogonal to this fix.

## 2. Spend tracking

**`callHaiku()` changes shape** — currently returns just the text; add
`usage`:

```js
return { text, usage: data.usage }; // data.usage: {input_tokens, output_tokens}
```

**`generateLesson()`** sums `usage` across both attempts (the
invalid-JSON retry is real, billed spend even when the lesson is ultimately
dropped) and returns it alongside the parsed lesson (or alongside `null` on
total failure — spend still happened and still gets recorded).

**New table**:

```sql
CREATE TABLE IF NOT EXISTS api_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at    TEXT NOT NULL,
  session_id    TEXT,
  input_tokens  INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL
)
```

One row per `generateLesson()` call (i.e. per turn that was worthy and had
a listener), win or lose. Only rows where a real API response with a
`usage` field came back are recorded — auth failures (401/403) and network
errors never reach that point, so there's nothing to log for those (correct:
nothing was billed).

**Pricing** — hardcoded constants, current Haiku 4.5 rates:

```js
const HAIKU_INPUT_PER_MTOK = 1.00;
const HAIKU_OUTPUT_PER_MTOK = 5.00;
const costUsd = (inputTokens / 1e6) * HAIKU_INPUT_PER_MTOK
             + (outputTokens / 1e6) * HAIKU_OUTPUT_PER_MTOK;
```

**All-time cost**: `SELECT SUM(input_tokens), SUM(output_tokens) FROM
api_usage`, computed server-side, exposed on `/status` (extend the existing
response with `allTimeCostUsd`) so the garage picks it up on page load.

**This-tab cost**: computed **client-side only**, no server bookkeeping.
Every `lesson` SSE broadcast gains a `usage: {inputTokens, outputTokens,
costUsd}` field for that specific generation call; the garage accumulates it
in React state starting from 0 on page load. This matches "since the tab was
opened, resets on refresh" exactly, and it means an already-open tab's
all-time number can update live too — just add the same increment to both
running totals when a `lesson` event arrives, regardless of which
session_id produced it.

## 3. Cost hover UI

- Small, subtle element near the existing footer pill (same understated
  treatment as the "demo mode" pill) — nothing visible by default, revealed
  on hover, consistent with the app's "light is feedback" design law.
- **Hidden entirely** in demo mode, and hidden in real mode until the first
  real lesson has actually been generated — never shows a bare "$0.00 ·
  $0.00". Appears the moment the first `lesson` SSE event with `usage`
  lands.
- Once visible: something like `$0.0031 this tab · $0.42 all-time`.

## Checklist

- [ ] `session_progress` table created; upsert on every `Stop`, per the
      advance rules above
- [ ] Worthiness + excerpt scoped to `newSteps`, not the full transcript
- [ ] `callHaiku()` returns `usage`; `generateLesson()` sums it across
      attempts and returns it even on failure
- [ ] `api_usage` table created; one row per `generateLesson()` call with a
      real API response
- [ ] `/status` includes `allTimeCostUsd`
- [ ] `lesson` SSE payload includes `usage: {inputTokens, outputTokens,
      costUsd}`
- [ ] Garage accumulates this-tab cost client-side from SSE events only;
      no persistence, resets on refresh
- [ ] Cost hover UI: hidden until first real lesson; footer-pill-style
      hover reveal; both numbers shown
- [ ] Test: one Claude Code session, multiple turns, each with an edit —
      confirm one lesson per worthy turn, not one lesson for the whole
      session and not duplicate lessons for the same edits
- [ ] Test: a turn with no Edit/Write produces no lesson and the cursor
      still advances (verify via `session_progress.steps_mined`)
- [ ] Test: close the garage tab mid-generation, confirm cursor does not
      advance, confirm the same steps are picked up next time a tab is open
