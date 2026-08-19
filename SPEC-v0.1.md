# Lotl — v0.1 Spec: "The Garage Comes Alive"

## What this draft is

A single-page web app: a matte-black pixel-art workshop garage inhabited by a
small creature (the Lotl) who paces, climbs, asks one hardcoded question, and
reacts to the answer. **No backend, no Claude Code integration, no real lesson
generation yet.** The goal of this draft is exclusively: the creature feels
ALIVE and the full lesson loop demos end-to-end with static content.

## Scope

**IN:**
- Garage scene (layout below), rendered dark, minimal, warm-light-only
- Creature with full state machine + sprite animation (pixel maps included below)
- One hardcoded lesson (debounce question, content below)
- Procedural chiptune background music + SFX via Tone.js (no audio files)
- Mute button, top-right corner
- Dev trigger: pressing **L** (and clicking the bell prop) drops the lesson

**OUT (do not build):**
- Claude Code hooks, transcript parsing, API calls, SQLite, SSE
- Payments, onboarding, settings, history
- "Show me in my code" functionality — render the tool chest as a visual
  asset only, non-interactive this draft
- "What else happened" — static footer text only

## Stack

- React, single page. Vite is fine.
- Scene + creature rendered on HTML canvas (sprites are pixel maps, drawn
  programmatically — see manifest). UI cards (question/answers) are DOM
  elements positioned over/around the canvas, styled per the design language.
- `image-rendering: pixelated` on all sprite canvases. Never smooth-scale.
- Tone.js for all audio. No audio asset files anywhere.

## Design language (hard rules — do not freestyle)

- Background: `#080808`. Surfaces `#0d0c0a`–`#12100d`. Hairline borders
  `#1a1a1a`–`#2b241a`.
- **Warm amber `#e8b87a` is the ONLY hue in the UI.** No green, no red, no
  blue, no neon, anywhere. Feedback is expressed with LIGHT (brightness/
  opacity), not color changes.
- Typography: clean sans-serif (system stack fine) for human text; monospace
  only for metadata (project name, timestamps).
- Background props (shutter door, shelving, pegboard) are near-silhouette:
  `#141312`–`#181613` range. They should be felt, not looked at.
- Minimal. When in doubt, remove.

## Garage layout (top to bottom)

1. **Top bar** — app name "lotl" left; right side: mute button (tiny speaker
   icon) + status dot (amber) + "watching" label.
2. **Hanging sign** — centered, holds the lesson hook line. Thin amber
   underglow strip (opacity ~0.5), two thin hanger lines above it.
3. **Small hanging bulb** — between sign and bench, faint warm light cone
   (amber at ~5% opacity).
4. **Workbench** (center, ~74% width) — the main stage. Lamp mounted above it
   with a light cone (amber, ~5% opacity idle). Bench has visible legs. The
   question text + three answer buttons live ON the bench card.
5. **Ladder** — leaning against the bench's left side, running from bench
   level down to the floor. Two rails + rungs, wood-dark `#26211a`/`#221d16`.
   This is the creature's route.
6. **Tool chest** — below bench, offset left. Drawer slats. Label:
   "Show me in my code ▸". NON-INTERACTIVE this draft.
7. **Bell** — small prop mounted near the sign or top of ladder. Clicking it
   (or pressing L) triggers the lesson drop. Subtle; no glow until it rings.
8. **Floor** — concrete line with seams across the bottom. The creature's
   crate sits bottom-left area. Open pacing ground.
9. **Footer bar** — "1 concept today" left, "What else happened ▸" right
   (static text, non-functional).
10. **Background silhouettes** — shutter door (right), shelving with vague
    objects (left), pegboard with tool outlines (upper middle). Near-invisible.

Reference: the conversation this spec came from contains rendered wireframes
of this exact layout. Match them.

## The creature — state machine

States and transitions:

```
IDLE ──(bell rung / L pressed)──> NOTICE ──> WALK_TO_LADDER ──> CLIMB ──>
ON_BENCH_ASKING ──(answer clicked)──> REACTING ──(~2s)──> LINGER (~10s or
until user clicks away) ──> CLIMB_DOWN ──> IDLE
```

**IDLE** (default): paces the floor between crate and ladder. Behavior must be
randomized, not metronomic: walk a short random distance (walk A/B alternating
~8fps, position tweened), pause 2–6s (idle frill-sway loop: base → mid → down
→ mid, ~2fps, gentle), occasionally longer pause. Movement speed: slow, calm.
He owns the room; he is not busy.

**NOTICE**: brief pause, then heads for the ladder.

**CLIMB / CLIMB_DOWN**: back-view climb frames A/B alternating as he tweens
vertically up/down the ladder rail. On reaching bench top, hop onto bench
surface (small arc tween).

**ON_BENCH_ASKING**: talking sprite, positioned standing on the bench card's
top edge (right side). Question card content fades/types in below him.

**REACTING — correct**: celebrate sprite; lamp cone opacity animates 0.05 →
0.14 and eases back to ~0.08 over ~1.5s; chosen answer button gets amber
border glow (`#e8b87a` at ~35% border) and warm-tinted background.

**REACTING — wrong**: head-scratch sprite (goggles pushed up, squint); lamp
dips 0.05 → 0.03 briefly then recovers; correct answer gains the amber glow;
chosen wrong answer dims to ~35% opacity. NO red. NO shame copy.

**LINGER**: creature sits/stands calmly on bench (idle sway frames) while the
reveal text stays readable. Lesson card persists until user clicks outside it
or presses Esc — reading never races the animation. Then he climbs down.

Sprite frame rate: ~8fps for walk/climb, ~2fps for frill sway. All movement
uses easing (ease-in-out), never linear teleports.

## Sprite manifest — pixel maps

Grid: 24 wide × 21 tall. Render at 2× in-app (48×42 px). Characters map to
palette:

```
K = #2a2018 (outline)   C = #ead7b5 (cream)   R = #c1734d (rust)
G = #e8b87a (amber)     B = #4a3826 (leather)  E = #2a2018 (eyes)
. = transparent (do not paint)
```

**BASE / IDLE (frills up):**
```
....KCCCCCCCCCCCCK......
...KCCCCCCCCCCCCCCK.....
...KBBGGGGBBGGGGBBK.....
...KBBGGGGBBGGGGBBK.....
.RRKCCCCCCCCCCCCCCKRR...
RRRKCCCECCCCCCECCCKRRR..
.RRKCCCECCCCCCECCCKRR...
...KCCCCCCKKCCCCCCK.....
....KCCCCCCCCCCCCK......
.....KRRCCCCCCRRK.......
.....KRCCCCCCCCRK.......
....RKRCCCCCCCCRKR......
....RKRCCCCCCCCRKR......
.....KRCCCCCCCCRK.......
.....KBBBBGGBBBBK.......
.....KRCCCCCCCCRK.......
.....KRRCCCCCCRRKRR.....
......KRRRRRRRRK.RRR....
.......KRRK.KRRK........
.......KRRK.KRRK........
......KRRRK.KRRRK.......
```

**IDLE — frills mid** (rows 4–6 replace base):
```
row4: ..RKCCCCCCCCCCCCCCKR....
row5: .RRKCCCECCCCCCECCCKRR...
row6: RRRKCCCECCCCCCECCCKRRR..
```

**IDLE — frills down** (rows 4–7 replace base):
```
row4: ...KCCCCCCCCCCCCCCK.....
row5: ..RKCCCECCCCCCECCCKR....
row6: .RRKCCCECCCCCCECCCKRR...
row7: ..RKCCCCCCKKCCCCCCKR....
```
Sway cycle: base → mid → down → mid → loop.

**WALK A** (rows 18–20 replace base):
```
row18: ......KRRK...KRRK.......
row19: ......KRRK...KRRK.......
row20: .....KRRRK....KRRRK.....
```

**WALK B** (rows 18–20 replace base):
```
row18: .......KRRKKRRK.........
row19: .......KRRKKRRK.........
row20: ......KRRRKKRRRK........
```

**THINKING** (goggles down over eyes — rows 2,3,5,6,7 replace base).
Not used in this draft's loop but include in the sprite module for later:
```
row2: ...KCCCCCCCCCCCCCCK.....
row3: ...KCCCCCCCCCCCCCCK.....
row5: RRRKBBGGGGBBGGGGBBKRRR..
row6: .RRKBBGGGGBBGGGGBBKRR...
row7: ...KCCCCCCCKKCCCCCK.....
```

**TALKING** (rows 8–12 replace base):
```
row8:  ....KCCCCCKKCCCCCK......
row9:  .....KRRCCCCCCRRKR......
row10: .....KRCCCCCCCCRKR......
row11: ....RKRCCCCCCCCRK.......
row12: ....RKRCCCCCCCCRK.......
```

**CELEBRATING** (rows 7–12 replace base):
```
row7:  ...KCCCCCKKKKCCCCCK.....
row8:  ..R.KCCCCCCCCCCCCK.R....
row9:  ...R.KRRCCCCCCRRK.R.....
row10: ....RKRCCCCCCCCRKR......
row11: .....KRCCCCCCCCRK.......
row12: .....KRCCCCCCCCRK.......
```

**WRONG ANSWER / HEAD SCRATCH** (rows 0–3 and 5–7 replace base):
```
row0: ....KCCCCCCCCCCCCKRR....
row1: ...KCCCCCCCCCCCCCCKR....
row2: ...KBBGGGGBBGGGGBBKR....
row3: ...KBBGGGGBBGGGGBBKR....
row5: RRRKCCCCCCCCCCCCCCKRRR..
row6: .RRKCCEECCCCCEECCCKRR...
row7: ...KCCCCCKCKCKCCCCK.....
```

**CLIMB A** (back view, full map):
```
..RRKRRRRRRRRRRRRKRR....
...KRRRRRRRRRRRRRRK.....
...KBBBBBBBBBBBBBBK.....
...KRRRRRRRRRRRRRRK.....
.RRKRRRRRRRRRRRRRRKRR...
RRRKRRRRRRRRRRRRRRKRRR..
.RRKRRRRRRRRRRRRRRKRR...
...KRRRRRRRRRRRRRRK.....
....KRRRRRRRRRRRRK......
.....KRRRRRRRRRRK.......
.....KRRRRRRRRRRK.......
.....KRRRRRRRRRRK.......
.....KRRRRRRRRRRK.......
.....KRRRRRRRRRRK.......
.....KBBBBBBBBBBK.......
.....KRRRRRRRRRRK.......
.....KRRRRRRRRRRK.......
......KRRRRRRRRK........
.......KRK..KRRK........
............KRRK........
............KRRRK.......
```

**CLIMB B** (replace climb A rows 0, 2, 18–20):
```
row0:  ....KRRRRRRRRRRRRK......
row2:  .RRKBBBBBBBBBBBBBBKRR...
row18: .......KRRK..KRK........
row19: .......KRRK.............
row20: ......KRRRK.............
```

Implementation note: store maps as string arrays in one sprites module;
render to canvas with a shared draw function. Sprites stay editable as text.

## Hardcoded lesson content

- Hook line (sign): "Claude slipped a debounce into your search bar"
- Metadata line: "my-project · just now"
- Question: "Why does it wait 300ms before searching?"
- Options: ["Smoother animation", "Avoids an API call on every keystroke",
  "Gives the database time to update"] — correct index: 1
- Reveal (correct): "Exactly right. Without the debounce, typing fires a
  request per keystroke — seven searches for one word. Waiting until you pause
  means only the search you meant hits the server."
- Reveal (wrong): "Close — the real culprit is chattier than that. Without the
  debounce, every keystroke fires its own API request. The wait collapses them
  into one."

## Audio (all Tone.js, all procedural, no files)

**Music:** quiet lo-fi chiptune loop. Sparse, mellow, slow (~70–85 BPM), minor
or dorian, soft square/triangle leads, long gaps between phrases. Mood:
rainy-night workshop, someone tinkering late. NOT energetic game music, NOT
Mario. Volume low by default (~-18dB). Loops seamlessly.

**SFX (synthesized, subtle — restraint is the spec):**
- Walk: extremely subtle soft tick per step-pair, low-passed, barely audible.
  If in doubt, quieter.
- Climb: soft wooden tap per rung, slightly more present than walk.
- Lamp flare (correct): warm rising chime/swell, short, satisfying, gentle.
- Lamp dim (wrong): soft low thud/downward tone, neutral — must NOT sound
  like a punishment buzzer.
- Bell (lesson drop): single small clear bell ding.

**Mute button:** top-right in the top bar. Tiny speaker icon, toggles ALL
audio (music + SFX). Persist choice in a JS variable this draft (no
localStorage). Audio must not start until first user interaction (browser
autoplay rules) — start it lazily on first click/keypress.

## Controls

- **L** key or clicking the bell: drop the lesson (full sequence runs)
- Click an answer: reaction sequence
- Click outside lesson card / **Esc**: dismiss card, creature climbs down
- Mute button: toggle audio

## Acceptance checklist (draft is done when)

- [ ] Creature paces with randomized, non-metronomic idle behavior; frill sway
      plays during pauses
- [ ] L / bell triggers: notice → walk → climb (back view, frames alternating)
      → hop to bench → talking sprite → question appears
- [ ] Correct answer: celebrate sprite + lamp flare + amber glow on chosen
      answer + rising chime
- [ ] Wrong answer: head-scratch sprite + brief lamp dip + correct answer
      glows amber + soft low tone; nothing red, nothing shaming
- [ ] Card persists until dismissed; creature then climbs down and resumes
      pacing
- [ ] Music loops quietly; mute kills everything; no audio before first
      interaction
- [ ] Zero colors outside the palette; all sprites crisp (no smoothing)
- [ ] Tool chest, crate, silhouettes, footer all present per layout
