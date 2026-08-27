# Lotl

A little creature that lives in a garage next to your terminal and teaches
you what Claude Code just did — one concept per turn, under 90 seconds.

You keep vibe-coding. Lotl quietly turns each real edit into a tiny lesson,
so you actually understand the code piling up in your repo.

## Get started

One-time setup:

```bash
npm install -g lotl-cli
```

Then, from any directory:

```bash
lotl
```

That's it. This one command:

- starts the local Lotl server (`127.0.0.1:4321` — nothing leaves your machine)
- registers itself with Claude Code, so it automatically hears when a session goes idle
- opens the garage in its own dedicated Chrome window

First run takes a few extra seconds to build the garage UI — every run after
that is instant.

> Running from a clone instead of the installed package? `node bin/lotl.js`
> from the repo root does the same thing.

## Bring your own key

Lotl runs in a **free demo mode** with no setup — press **L** in the garage
to see a sample lesson and get a feel for it.

To get real lessons generated from your actual Claude Code sessions, add
your own Anthropic API key. The garage will prompt you for this, or you can
do it yourself:

```bash
echo "ANTHROPIC_API_KEY=your-key-here" >> ~/.lotl/.env
```

Get a key at [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys).
Lotl picks it up automatically within a few seconds — no restart needed. Your
code and transcripts never leave your machine; the only outbound call is the
lesson-generation request to Anthropic's API, billed to your own key. Lessons
cost a fraction of a cent each — a running total is visible in the garage
(hover the usage indicator in the top bar).

## Using it

`lotl` runs in its own terminal tab or pane — alongside wherever Claude Code
is running, not inside it. Start it once and leave it running in the
background; you don't re-run it per session or per prompt. It just needs to
already be up before a Claude Code turn ends, since the Stop hook depends on
a live server to talk to.

1. Prompt Claude Code and let it work, same as always.
2. When the turn ends and Claude Code goes idle, Lotl checks whether
   anything worth teaching happened (an actual edit — chatting or read-only
   turns are skipped).
3. If so, a lesson appears in the garage, and the garage window raises
   itself to the front automatically — you don't need to go find the tab.
   It won't steal your keyboard focus doing this: everything in the garage
   is mouse-only, so wherever you were typing stays exactly where it was.
4. One concept, one question, three options. Answer it — right or wrong,
   you get a short explanation, plus a prompt-suggestion you can paste
   straight into your next Claude Code message if you want to poke at the
   concept further.

Leave the garage window open while you work — that's what it's watching for.
Close it and lessons just wait quietly until you reopen it; nothing is lost,
nothing queues up and dumps on you all at once.

## Known limitations

**Multiple concurrent Claude Code sessions.** Lotl runs as a single global
server and window. If you run more than one Claude Code session at once
(e.g. two different project directories at the same time), Lotl can't tell
which one you're actually looking at — it only knows which project a
finished turn came from, not which terminal has your attention. The garage
window auto-raises for whichever session finishes a turn first, which may
interrupt you with a lesson from a project you weren't focused on. Known
gap, not yet solved — Lotl is built and tested around one active session
at a time.

## Design language

Matte black workshop. Warm light is the only hue — light is feedback, not
color. One concept per turn. The creature owns the space; the lesson wins.
