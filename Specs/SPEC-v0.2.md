# Lotl — v0.2 Spec: "Habitat Polish"

## Position in the roadmap

v0.1 ("The Garage Comes Alive") → **v0.2 (this — habitat polish)** →
v0.3 (functionality: Claude Code hook, transcript parsing, real lesson
generation via Haiku, SQLite, SSE).

v0.2 assumes v0.1 is built and passing its acceptance checklist. Everything
here refines the living-creature layer before any backend work begins. Design
language rules from v0.1 (matte black, warm amber #e8b87a as the only hue,
minimal, sprites crisp, light-not-color feedback) remain in full force.

## 1. Multi-level roaming (replaces floor-only idle)

- **Perches:** (1) the floor — pacing zone between crate and ladder; remains
  his most common spot, ~60% of idle time; (2) the top of the tool chest;
  (3) the workbench top.
- He travels between perches ONLY via existing routes: the ladder (climb
  sprites, back view) and small hop tweens between adjacent surfaces. **No
  free pathfinding, no physics** — a simple waypoint graph.
- Idle logic: at randomized intervals (roughly every 20–60s), he may decide
  to relocate to another perch. Timing must feel unpredictable, never
  metronomic.
- When a lesson drops, he travels from WHEREVER he currently is to the bench
  (shortest route through the waypoint graph) — do not teleport him.
- After dismissing a lesson he does NOT have to return to the floor — he may
  linger on the bench or move to any perch per the idle logic.

## 2. Floor idle activities (new sprites in manifest below)

While on the floor, idle behavior picks from a weighted activity pool. Never
the same activity twice in a row. Rough weights: pace/stand 40%, sit on crate
25%, tinker 20%, nap 15%.

- **Sit on crate:** hops onto his crate, sits with legs dangling (sit sprite),
  frill-sway continues while seated. Duration 8–20s.
- **Tinker at the toolbox:** walks to the toolbox prop, tinker A/B frames
  alternate at ~2–3fps with slight irregularity (NOT metronomic — occasional
  skipped beat). Amber wrench pixel is part of the sprite. Duration 6–15s.
- **Nap against the crate:** sits (nap sprite, eyes closed), a tiny 2–3px "z"
  glyph appears above his head, drifts up ~4px while fading, repeats every
  ~2s. Duration 15–40s. A lesson drop interrupts the nap: he wakes (brief
  base-idle frame) before routing to the bench.

**New prop — floor toolbox:** small open toolbox, ~12×8 px equivalent, sits
on the floor between crate and ladder. Leather-dark body (#4a3826 range),
single amber latch pixel. Same silhouette-restraint as other props.

**New glyph — "z":** 2–3px, cream #ead7b5 at ~60% opacity.

## 3. Rare alive moments

Low-frequency events, any perch, each firing independently roughly once per
3–5 minutes (randomized, never on a fixed timer, never two within 30s of
each other):

- **Glance at viewer:** eyes shift one pixel toward camera (glance sprite),
  hold 0.8–1.5s, return to base. No sound.
- **Goggle adjust:** hand up, taps goggles (goggle-adjust sprite), ~1s. No
  sound, or a single sub-audible tick.
- **Stretch + yawn:** arms up, eyes closed, mouth wide (stretch sprite),
  ~1.5s, back to idle. Optional: tiny soft exhale tone, very quiet.

## 4. Lesson position variance

During ON_BENCH_ASKING, the creature does NOT stand in the same spot every
time. Three anchor positions on the bench top edge (left third, center,
right third); one is chosen at random per lesson. He stays within the bench's
vicinity — never off the bench, never floating beside the card. Speech/
question association must remain visually clear from all three anchors.

## 5. Ten baked-in static questions

Replaces v0.1's single hardcoded lesson. Stored as a static array; on each
lesson drop (L key / bell), the next question is chosen at random with no
repeats until all ten have appeared (shuffle-bag). Format per lesson:
hook line (sign), question, three options, correct index, correct reveal,
wrong reveal. All "you/your code" framing — written as if Claude Code did
this in the user's project.

1. **Debounce** — Hook: "Claude slipped a debounce into your search bar."
   Q: "Why does it wait 300ms before searching?"
   Options: ["Smoother animation", "Avoids an API call on every keystroke",
   "Gives the database time to update"] — correct: 1.
   Correct reveal: "Exactly right. Without it, typing fires a request per
   keystroke — seven searches for one word. Waiting until you pause means
   only the search you meant hits the server."
   Wrong reveal: "Close — the real culprit is chattier than that. Without the
   debounce, every keystroke fires its own API request. The wait collapses
   them into one."

2. **Environment variables** — Hook: "Claude moved your API key into a .env
   file."
   Q: "Why not just leave the key in the code?"
   Options: ["Code with keys in it runs slower", "Anyone who sees the code
   sees the key", "The key expires unless it's in .env"] — correct: 1.
   Correct reveal: "Right. Push that file to GitHub and your key is public —
   bots scrape repos for exactly this. The .env stays on your machine; the
   code just reads from it."
   Wrong reveal: "Not quite — it's about exposure. Code gets shared, pushed,
   and screenshotted. A key inside it travels everywhere the code goes. The
   .env file stays home."

3. **Async/await** — Hook: "Claude put an 'await' in front of your fetch."
   Q: "What is 'await' actually doing there?"
   Options: ["Making the request faster", "Pausing that function until the
   data arrives", "Retrying the request if it fails"] — correct: 1.
   Correct reveal: "Yep. The fetch takes time — without await, your code
   barrels ahead and tries to use data that hasn't arrived yet. Await says:
   hold this function here until the response lands."
   Wrong reveal: "Not this time — await doesn't speed anything up or retry.
   It pauses the function at that line until the data actually arrives, so
   the next line isn't working with nothing."

4. **Try/catch** — Hook: "Claude wrapped your API call in a try/catch."
   Q: "What happens without it if the request fails?"
   Options: ["The error crashes that part of your app", "The request silently
   retries", "Nothing — failures are ignored by default"] — correct: 0.
   Correct reveal: "Exactly. An unhandled failure throws an error that can
   take the whole flow down. The catch block is a safety net: the failure
   lands somewhere you control, and you decide what the user sees."
   Wrong reveal: "The opposite, actually — nothing retries or gets quietly
   ignored. An unhandled failure throws, and that can crash the flow. Try/
   catch gives the failure a safe place to land."

5. **Caching** — Hook: "Claude started caching your API results."
   Q: "Why store a copy instead of fetching fresh every time?"
   Options: ["Fetching twice corrupts the data", "The same answer twice
   shouldn't cost two trips", "APIs block repeat requests"] — correct: 1.
   Correct reveal: "Right. If the answer hasn't changed, refetching it burns
   time and API quota for nothing. The cache serves the copy instantly — the
   trade is you now decide when a copy is too old to trust."
   Wrong reveal: "Not quite — refetching is safe, just wasteful. Same
   question, same answer: the second trip buys you nothing. The cache serves
   the stored copy instantly instead."

6. **Parameterized queries** — Hook: "Claude rewrote how your query handles
   user input."
   Q: "Why not build the query by gluing the user's text into it?"
   Options: ["Glued strings run slower at scale", "User text can smuggle in
   its own commands", "Databases reject long strings"] — correct: 1.
   Correct reveal: "Exactly — that's SQL injection. If the input IS part of
   the command, a user can type commands. Parameterized queries keep input
   as pure data: it can never be executed, only compared."
   Wrong reveal: "It's sneakier than performance — it's safety. Glue user
   text into a query and the user can type SQL of their own. Parameters keep
   input as data, never as command."

7. **Loading states** — Hook: "Claude added a loading state to your page."
   Q: "What's the real job of that spinner?"
   Options: ["Covering up slow code", "Telling the user the app heard them",
   "Keeping the request alive"] — correct: 1.
   Correct reveal: "Right. A silent wait feels broken — users click again,
   or leave. The spinner is communication: request received, working on it.
   Perceived speed is part of the product."
   Wrong reveal: "Not mechanical — psychological. The spinner doesn't affect
   the request at all. It tells the human the app heard them, which is the
   difference between 'loading' and 'broken'."

8. **Small commits** — Hook: "Claude made three commits instead of one."
   Q: "Why split the work into separate commits?"
   Options: ["Git limits how big a commit can be", "Each change can be
   understood or undone on its own", "More commits look more productive"] —
   correct: 1.
   Correct reveal: "Exactly. A commit is a checkpoint. Three small ones mean
   you can read each change alone — and roll back the broken one without
   losing the other two. One giant commit is all-or-nothing."
   Wrong reveal: "No limits, no optics — it's about checkpoints. Small
   commits can be read alone and undone alone. One giant commit means one
   bug drags everything else down with the rollback."

9. **State updates in React** — Hook: "Claude used setState instead of just
   changing the variable."
   Q: "Why not assign the new value directly?"
   Options: ["Direct assignment is slower", "React only re-renders when told
   through setState", "Variables are read-only in React"] — correct: 1.
   Correct reveal: "Right. React doesn't watch your variables — it redraws
   when setState tells it something changed. Assign directly and the data
   changes but the screen never hears about it."
   Wrong reveal: "Not speed, not read-only — it's signaling. React redraws
   only when setState fires. Change a plain variable and the value updates
   silently while the screen shows the old one forever."

10. **Rate limiting** — Hook: "Claude added a retry-with-backoff to your API
    calls."
    Q: "The API returned a 429 — what is it telling you?"
    Options: ["The server crashed", "You're asking too fast — slow down",
    "Your API key expired"] — correct: 1.
    Correct reveal: "Exactly. 429 is 'too many requests' — a speed limit,
    not a failure. Backoff waits a moment and retries, waiting longer each
    time, so you slide back under the limit instead of hammering it."
    Wrong reveal: "The server's fine and so is your key — 429 is a speed
    limit. You asked too often, too fast. Backoff retries with growing
    pauses until you're back under the limit."

## 6. Audio additions (Tone.js, same restraint rules as v0.1)

- **Surface hop:** soft, short thud. Quieter than the climb taps.
- **Sit on crate:** single soft creak/settle.
- **Tinker:** tiny metallic tick per wrench frame — IRREGULAR timing (a
  skipped or late tick here and there). Regular ticks read mechanical.
- **Nap:** silence, or a barely-audible slow tone at breathing tempo.
  Silence is acceptable; when in doubt, silence.
- **Stretch/yawn:** optional single soft exhale, very quiet.
- Rare-moment events (glance, goggle adjust) are silent.

## 7. Background visibility bump

The v0.1 silhouettes (shutter, shelving, pegboard, and their contents) are
slightly too dark. Raise them one notch: from the #141312–#181613 range to
roughly **#1c1915–#221d18**. They should now be readable as objects at a
glance while still clearly background — felt first, seen second. Do NOT add
detail or color; brightness only. Floor line and seams get the same +1 notch.

## 8. New sprite manifest (adds to v0.1 manifest; same grid, palette, and
rendering rules)

All are edits on the v0.1 BASE map — only changed rows listed.

**SIT (crate)** — rows 17–20:
```
row17: ......KRRRRRRRRK.RRR....
row18: .....KRRRRRRRRRRK.......
row19: ......KRK....KRK........
row20: ......KRK....KRK........
```

**TINKER A** (wrench low) — rows 11–14:
```
row11: .....KRCCCCCCCCRKR......
row12: .....KRCCCCCCCCRK.R.....
row13: .....KRCCCCCCCCRK.R.....
row14: .....KBBBBGGBBBBK..GR...
```

**TINKER B** (wrench up) — rows 11–12:
```
row11: .....KRCCCCCCCCRKR......
row12: .....KRCCCCCCCCRKRG.....
```

**NAP** (eyes closed, seated) — rows 5–6 and 17–20:
```
row5:  RRRKCCCCCCCCCCCCCCKRRR..
row6:  .RRKCCKKCCCCCKKCCCKRR...
row17: ......KRRRRRRRRK.RRR....
row18: .....KRRRRRRRRRRK.......
row19: ......KRK....KRK........
row20: ......KRK....KRK........
```

**GLANCE** (eyes toward viewer) — rows 5–6:
```
row5: RRRKCCCCECCCCCCECCKRRR..
row6: .RRKCCCCECCCCCCECCKRR...
```

**GOGGLE ADJUST** — rows 2–3:
```
row2: ...KBBGGGGBBGGGGBBKR....
row3: ...KBBGGGGBBGGGGBBKR....
```

**STRETCH + YAWN** — rows 5–12:
```
row5:  RRRKCCCCCCCCCCCCCCKRRR..
row6:  .RRKCCKKCCCCCKKCCCKRR...
row7:  ...KCCCCCKKKKCCCCCK.....
row8:  ..R.KCCCCCCCCCCCCK.R....
row9:  ...R.KRRCCCCCCRRK.R.....
row10: ....RKRCCCCCCCCRKR......
row11: .....KRCCCCCCCCRK.......
row12: .....KRCCCCCCCCRK.......
```

## 9. Backlog (parked, not in this build)

- [ ] Cursor awareness — creature reacts when the mouse comes near him.
      High liveliness payoff, real scope cost. Revisit after v0.3.
- [ ] Sweep-the-floor idle activity (push-broom prop + 2 frames).

## Product direction note (for v0.3 lesson design — not set in stone)

Goal refinement: lessons teach the underlying theory so the user understands
what's going on AND can direct/prompt Claude better afterward. Understanding
as a lever for better output, not education for its own sake. Concrete idea:
reveal text can end with an optional "next time, you could tell Claude: ..."
line that converts the concept into a prompt. Guardrail: theory stays
anchored to the user's actual session/code — never generic CS lectures.

## Acceptance checklist

- [ ] Creature visits all three perches over a ~5 minute window, floor
      clearly dominant
- [ ] All travel uses ladder climbs / hop tweens — never a teleport
- [ ] Floor idle rotates through pace, sit, tinker, nap; never the same
      activity twice consecutively; nap is interruptible by a lesson drop
- [ ] Toolbox prop present; wrench visible in tinker frames; "z" glyph
      drifts and fades during nap
- [ ] All three rare moments observed within ~10 minutes of watching; none
      fire on a predictable rhythm
- [ ] Lesson drop from a non-floor perch routes directly to the bench;
      creature's bench position varies across lessons (three anchors)
- [ ] Ten questions serve in shuffle-bag order — no repeat until all ten
      have appeared
- [ ] New sounds present, subtle, obeying the restraint rules; tinker ticks
      are irregular
- [ ] Background objects readable at a glance but still background;
      brightness raised, no new detail or color
- [ ] Idle timing feels organic — a viewer cannot predict his next move
