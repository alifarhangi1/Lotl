# Testing the Stop-hook pipeline

How to check that a Claude Code session actually turns into a lesson in the
garage. Covers the components involved, how to reach each one, and both a
full real-session test and a fast synthetic one.

## Components & how to reach them

| Piece | How to check it |
|---|---|
| Lotl server | `node server/index.js` from repo root. Binds to `127.0.0.1:4321` only. |
| Server health | `curl http://127.0.0.1:4321/health` |
| Key state | `curl http://127.0.0.1:4321/status` → look for `"keyed":true` |
| SSE stream | `GET /events` — what the garage tab subscribes to for live lessons |
| Garage UI | `cd app && npm run dev` (Vite). **Check the terminal for the actual port** — don't assume 5173, other projects' dev servers can grab it first. Confirm you have the right tab by checking the page title/content contains "Lotl". |
| API key file | `~/.lotl/.env` — must contain `ANTHROPIC_API_KEY=<real key>` |
| Lesson storage | `~/.lotl/lotl.db` (SQLite) — `sqlite3 ~/.lotl/lotl.db "select id, project, concept, created_at from lessons order by id desc limit 5;"` |
| Hook registration | `~/.claude/settings.json` → `hooks.Stop` should include `node <repo>/hook/lotl-hook.js` |

## Pre-flight checklist

- [ ] `curl http://127.0.0.1:4321/health` responds
- [ ] `curl http://127.0.0.1:4321/status` shows `"keyed":true`
- [ ] Garage tab is actually **open in a browser**, not just the dev server running — the server drops the lesson entirely with no queueing if no SSE listener is connected when generation finishes (ephemeral by design, see `server/index.js`)
- [ ] `~/.claude/settings.json` → `hooks.Stop` includes the `lotl-hook.js` command
- [ ] Note `sqlite3 ~/.lotl/lotl.db "select count(*) from lessons;"` before testing, to compare after

## Full real-session test

1. Start a **new** Claude Code session — hooks load at session start, so a
   session already running when you registered the hook won't pick it up.
2. Make at least one `Edit` or `Write` tool call. Chat-only or Bash-only
   sessions are silently skipped (`server/index.js` only mines sessions with
   real file changes).
3. Let the session go idle (`Stop` fires).
4. Expect, in order:
   - the hook exits instantly — it never blocks or slows the session
   - server console: `[lotl] session ended · project: ... · transcript: ...`
   - `[lotl] mining session · N steps ...`
   - `[lotl] lesson #N served · concept: ...`
   - a lesson card appears in the garage tab
5. Confirm: `select count(*) from lessons;` went up by 1.

## Fast synthetic test (no new session required)

Any existing transcript `.jsonl` that already contains an `Edit`/`Write` call
can be fed straight to the hook script, without waiting on a fresh session:

```bash
echo '{"session_id":"test","transcript_path":"<path-to-.jsonl>","cwd":"<project-dir>","hook_event_name":"Stop"}' \
  | node hook/lotl-hook.js
```

This exercises the real pipeline end to end (mining → Haiku → SQLite → SSE)
and makes a real, billed API call. Same rules apply: needs an open garage
tab, needs an Edit/Write in the transcript.

## Common failure points

- **Garage tab not open when generation finishes** → server logs `listener
  left mid-generation — lesson dropped`; nothing in the DB, nothing in the
  UI. Expected behavior, not a bug.
- **Session had no Edit/Write** → server logs `not lesson-worthy, skipping`.
  Expected.
- **Key invalid** → `/status` shows `"keyRejected":true`; setup panel shows
  "that key didn't work."
- **Testing in the same session where the hook was just registered** → it
  won't fire; hooks are loaded once at session start.
- **Multiple Vite dev servers running** → confirm which port is actually
  Lotl's `app/` (page content includes "Lotl") before assuming a default
  port.
