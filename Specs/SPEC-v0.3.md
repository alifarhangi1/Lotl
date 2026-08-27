# Lotl — v0.3 Spec: "Real Lessons"

## Position

Assumes v0.1, v0.2, and v0.2.1 are built. This spec connects the garage to
real Claude Code sessions: the creature stops serving demo questions and
starts teaching from what Claude actually did in the user's project.

Pipeline (first segment already exists from the v0 skeleton):

```
Claude Code Stop hook (EXISTS) → POST /session-ended (EXISTS) →
worthiness check → transcript excerpt builder → Haiku lesson generation →
SQLite → SSE push → garage plays the lesson
```

## 1. Lesson worthiness + listener check

On /session-ended, generate a lesson ONLY if BOTH:

1. **Worthiness:** the transcript contains at least one Edit or Write tool
   call. Chat-only sessions, pure Bash sessions, and trivial runs log the
   event and do nothing — the creature keeps idling.
2. **Listener:** at least one garage tab is currently connected via SSE.
   No listener → skip the Haiku call entirely. No audience, no lesson, no
   API spend. Lessons are ephemeral by product principle: Lotl teaches as
   you go; if you're not there, it has nothing for you. NO queueing, NO
   "lessons waiting" state, NO badges.

## 2. Transcript excerpt builder

- Parse the transcript JSONL (path from the hook payload).
- Extract: all Edit/Write/Bash tool_use entries (file path, old/new content
  or command) plus the assistant text immediately surrounding each (the
  reasoning — this is the goldmine).
- Cap the assembled excerpt at ~8,000 tokens. When over cap, keep the most
  recent changes and drop the oldest first (recent work is what the user
  remembers being done).
- Truncate any single file diff over ~150 lines to its head + tail.
- Attach project label: basename of the hook's cwd (e.g. "my-project").

## 3. Haiku lesson generation (BYOK)

- API key: `ANTHROPIC_API_KEY` env var on the server process. The user's
  key, the user's bill. Use the current Haiku model (claude-haiku-4-5).
- One call per lesson. System prompt requirements:
  - Pick exactly ONE concept from the session — the single highest-leverage
    thing for a developer who uses AI to write code and wants to understand
    it. Session-anchored, never a generic CS lecture.
  - Avoid-list: the concepts of the last 20 lessons (from SQLite) are
    passed in; do not pick any of them.
  - Match v0.2's question voice: playful hook line, one question, three
    plausible options (exactly one correct), warm non-shaming reveals.
  - Output ONLY strict JSON, no prose, no markdown fences:

```json
{
  "concept": "debounce",
  "hook_line": "Claude slipped a debounce into your search bar.",
  "question": "Why does it wait 300ms before searching?",
  "options": ["...", "...", "..."],
  "correct_index": 1,
  "correct_reveal": "...",
  "wrong_reveal": "...",
  "prompt_suggestion": "debounce any user-facing search inputs"
}
```

- `prompt_suggestion` is the theory-to-prompting payoff: a short imperative
  the user could paste into their next Claude Code prompt. Concrete and
  session-specific, under ~12 words.
- Parsing: strip accidental code fences, JSON.parse, validate all fields +
  exactly 3 options + correct_index in range. On invalid output: retry once
  with a "return only valid JSON" reminder; on second failure, drop the
  lesson silently (server log only).

## 4. SQLite (~/.lotl/lotl.db)

Replaces the events.jsonl append log.

- `lessons`: id, created_at, project, concept, lesson_json, answered
  (bool), answered_correct (bool nullable).
- Concept avoid-list = 20 most recent concepts by created_at.
- Record the user's answer when they tap an option (fire-and-forget POST
  from the garage). This is the seed of future stats — no stats UI in v0.3.

## 5. SSE push + garage integration

- `GET /events` — SSE endpoint. The garage connects on load and
  auto-reconnects.
- On a generated lesson: push the lesson JSON to connected clients. The
  garage runs the existing full sequence (notice → travel → climb → ask)
  with real content. Bell rings on arrival (existing sound).
- The lesson card gains one new element: the `prompt_suggestion`, rendered
  as the FINAL line of the reveal (both correct and wrong paths) — one
  line, monospace, amber-tinted, formatted like:
  `next time: "debounce any user-facing search inputs"` with a small copy
  icon that copies the quoted text. Inline and always visible with the
  reveal — never behind a button.
- Manual trigger (L/bell) remains as the dev/demo trigger serving static
  questions.

## 6. Keyless mode (no ANTHROPIC_API_KEY)

- Server starts fine without a key. Real generation is disabled; the ten
  static questions (v0.2 shuffle-bag) ARE the product in this mode — the
  built-in demo tier.
- One-time setup card in the garage: small, matte, explains setting
  ANTHROPIC_API_KEY and restarting the server, with a copy-able export
  line. The creature walks over and points at it (talking sprite) the
  first time. Dismissable; a tiny unobtrusive "demo mode" label remains in
  the footer until a key is detected.
- Invalid/expired key (API auth error): same treatment as keyless, with the
  card's text noting the key was rejected. Never surface raw API errors in
  the garage.

## 7. Failure philosophy (inherits from the hook)

Every failure fails SILENT toward the user: parse errors, API errors,
oversized transcripts, dead SSE connections → server console logs only. The
garage never shows an error state; worst case is simply "no lesson this
session." Lotl must never make the user's real work feel broken.

## Acceptance checklist

- [ ] Real Claude Code session with edits + open garage → creature delivers
      a lesson about that actual session within ~15s of session end
- [ ] Chat-only session → no lesson, no API call (server log confirms skip)
- [ ] No garage tab open → no API call (log confirms listener skip)
- [ ] Closing the tab mid-generation loses the lesson gracefully — nothing
      queued on reopen
- [ ] prompt_suggestion renders inline at the end of both reveal paths;
      copy icon works
- [ ] Same concept not repeated within 20 lessons (verify avoid-list in DB)
- [ ] Keyless mode: static questions serve, setup card appears once,
      creature points at it, demo-mode label shows
- [ ] Invalid key behaves as keyless with adjusted card text; no raw errors
      visible anywhere
- [ ] Kill the server mid-everything: Claude Code sessions remain completely
      unaffected (hook fails silent, exit 0)
- [ ] Answers recorded in SQLite with correctness
