# Lotl

A little creature that lives in a garage next to your terminal and teaches you
what Claude Code just did — one concept per session, under 90 seconds.

## How it works

1. Claude Code finishes a session → the **Stop** hook fires `hook/lotl-hook.js`
2. The hook relays the event (transcript path + cwd) to the local Lotl server
3. The server mines the session transcript, generates one lesson, and pushes it
   to the garage tab *(lesson generation: coming next)*

Everything runs on `127.0.0.1`. Your code never leaves your machine except the
lesson-generation call to the Anthropic API, using **your own API key**.

## The garage (v0.1 draft)

The garage UI lives in `app/` — a standalone React + Vite page per
`SPEC-v0.1.md` (no backend integration yet):

```bash
cd app
npm install
npm run dev
```

Press **L** (or click the bell at the top of the ladder) to drop the demo
lesson. Esc or clicking outside the card dismisses it. Mute is top-right.

## Setup (v0)

**1. Start the server** (zero dependencies, Node 18+):

```bash
node server/index.js
```

**2. Register the hook.** Add this to `~/.claude/settings.json`
(create the `hooks` key if it doesn't exist), replacing the path with the
absolute path to this repo:

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node /ABSOLUTE/PATH/TO/lotl/hook/lotl-hook.js"
          }
        ]
      }
    ]
  }
}
```

**3. Test it.** Run any Claude Code session in any project. When it goes idle,
the server terminal should print:

```
[lotl] session ended · project: /your/project · transcript: /path/to/transcript.jsonl
[lotl] transcript has N entries — ready to mine
```

If you see that, the pipeline is alive.

> Note: verify the exact hook config shape against the current Claude Code
> hooks docs (`/hooks` in Claude Code shows an interactive setup menu, which is
> the safest way to register it). Hook APIs evolve.

## Roadmap

- [x] Stop hook → server pipeline
- [ ] Transcript parser (tool calls + Claude's reasoning)
- [ ] Lesson generation (Haiku, one concept, one question, 3 options)
- [ ] SQLite storage (`~/.lotl/lotl.db`)
- [ ] SSE push to the garage tab
- [ ] The garage (React + canvas: bench, ladder, lamp, and the little guy)
- [ ] `npx lotl init` one-command install

## Design language (locked)

Matte black workshop. Warm light is the only hue — light is feedback, not
color. One concept per session. The creature owns the space; the lesson wins.
