# Lotl — Roadmap (brainstorm, 2026-07-19)

Caveat, in writing: everything past v0.4 is hypothesis. The real roadmap gets
written by what the first twenty users complain about. This file is
direction, not plan.

## v0.4 — "Sellable" (launch-debt version)

Everything here exists to convert the launch into the first sale. Nothing
else qualifies for this version.

- **`npx lotl init`** — one command: registers the Stop hook, starts the
  server, opens the garage. The gate between "cool demo on X" and "strangers
  running it." Highest priority post-launch.
- **License key + Gumroad / Lemon Squeezy** — $19 one-time. Free tier =
  keyless demo mode (already built); paid unlocks real lessons. Simple key
  check, no over-built licensing.
- **Pegboard mechanic** — every learned concept hangs as a tool on the
  pegboard. Progress rendered as the workshop filling up: no streaks, no XP,
  no numbers — a wall that slowly proves you understand your code. Passes
  the anti-gamification rule; makes "my wall after 3 weeks" screenshots.
- **First-run onboarding** — the creature introduces himself once. Thirty
  seconds of charm that sets retention.

## v0.5 — "Wider door"

- **Cursor support** — a large share of vibe coders are on Cursor, not
  Claude Code. Different transcript/hook mechanics, same pipeline. Roughly
  triples the addressable market; the single highest-leverage engineering
  investment after launch.
- **Adaptive difficulty** — answer correctness is already in SQLite; feed it
  to the Haiku prompt ("misses async questions, aces git ones") so lessons
  calibrate automatically.
- **Second lesson format** — occasionally "click the line that handles the
  failure" instead of multiple choice. One format goes stale by week four.
- **Multi-question turns** — 2-3 questions per turn instead of one (raised
  2026-08-04). Needs a lesson-flow redesign in Garage.jsx: `phase` state
  machine, `answer()`, and the reveal/dismiss loop all currently assume a
  single question per lesson. Also touches the Haiku prompt/schema
  (`questions: [...]` instead of singular fields) and `validateLesson()`.

## Long-term — three forks (ranked)

1. **The comprehension layer for AI coding** (current pick). The quiz is the
   wedge, not the product. End state: the lotl is what you trust to keep you
   oriented in a codebase you didn't hand-write — ask about any diff, any
   file, "what changed while I was gone." AI writes a growing share of all
   code; "I don't understand my own repo" compounds industry-wide. Real
   company territory.
2. **Character-led learning brand** (Duolingo path). The creature is the
   moat: new habitats, new subjects (SQL garage, systems-design workshop).
   Viable; drifts toward edtech economics, which are historically brutal.
3. **B2B swerve** — teams onboarding juniors onto AI-heavy codebases;
   engineering managers pay for "my juniors understand what they ship."
   Most lucrative, least aligned with the cozy consumer soul. Park unless
   users drag it there.

## Standing strategic truth

Anthropic or Cursor could ship native comprehension features any quarter.
Defenses are the three things platforms are bad at: **character, cross-tool
coverage, daily habit.** The creature is the moat, not decoration. If the
category gets platformed anyway, the mission still wins: one sale, public
receipts, founder credibility.
