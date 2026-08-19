# Lotl v0.2 — "Habitat Polish" build notes

Implements every section of `SPEC-v0.2.md` on top of the v0.1 app in `app/`.
Design-language rules from v0.1 (matte black, amber `#e8b87a` as the only hue,
light-not-color feedback) are untouched.

## What was built, per spec section

### §1 Multi-level roaming
The creature now lives on a three-perch waypoint graph: **floor** (dominant),
**tool-chest top**, and **bench top**. All travel uses existing routes — the
ladder (climb sprites) between floor and bench, and small arc-hop tweens
between floor and chest / floor and crate. No pathfinding, no physics, never a
teleport. Roughly every 20–60 s (randomized each time) he *may* decide to
relocate; picking the perch he's already on counts as deciding to stay, which
makes the floor share of idle time equal the pick weights (~58 % floor,
~21 % each for chest and bench).

### §2 Floor idle activities
A weighted pool — stand 20 / pace 20 / sit-on-crate 25 / tinker 20 / nap 15 —
with a hard "never the same activity twice in a row" rule:

- **Sit on crate**: walks over, hops onto the crate (surface hop thud + a
  soft creak), sits 8–20 s with the frill-sway continuing while seated
  (composed `sit`/`sitMid`/`sitDown` frames), hops off.
- **Tinker at the toolbox**: walks to the new floor toolbox and alternates
  the wrench frames at ~2–3 fps with a randomized interval **plus an 18 %
  chance of a skipped beat**, 6–15 s. Each frame flip has an 85 % chance of a
  tiny metallic tick — so the ticks are irregular by construction.
- **Nap against the crate**: sits at the crate's left side, eyes closed,
  15–40 s. A 3×3-pixel cream "z" glyph (60 % opacity) rises ~4 px and fades
  on a ~2 s cycle. A lesson drop interrupts the nap with a 0.5 s wake frame
  before he routes to the bench.

New props: **floor toolbox** (leather-dark `#3a2d1e`/`#4a3826`, open lid,
single 2×2 amber latch pixel) and the **"z" glyph** (SVG, engine-driven).

### §3 Rare alive moments
Three independent events — **glance at viewer** (0.8–1.5 s), **goggle adjust**
(~1 s), **stretch + yawn** (1.5 s, with a very quiet exhale) — each on its own
randomized 3–5 min clock (first firing 1.5–3 min so they're observable), never
two within 30 s of each other. They render as *overlays* on whatever idle beat
is running, with seated variants when he's on the crate, so they can fire on
any perch and in any posture. Glance and goggle are silent per spec.

### §4 Lesson position variance
Three anchors on the bench top edge (left third / center / right third), one
chosen at random per lesson. From the right anchor he flips to face the room.
Verified in-browser: consecutive lessons used the left and right anchors.

### §5 Ten baked-in questions
All ten lessons from the spec (debounce, .env, async/await, try/catch,
caching, parameterized queries, loading states, small commits, setState,
rate limiting) transcribed verbatim into `lesson.js`, served by a
**shuffle-bag**: the deck is shuffled, drawn without replacement, and only
reshuffled once empty — no repeats until all ten have appeared.

### §6 Audio additions (Tone.js, all procedural)
- `hop` — soft membrane thud at −31 dB (quieter than the −24 dB climb taps)
- `sit` — single brown-noise creak/settle through a 340 Hz low-pass
- `tick` — tiny metal-synth tick at −34 dB (irregularity lives in the engine)
- `exhale` — slow-attack pink noise at −36 dB for the stretch
- Nap is silent (spec: "when in doubt, silence"); glance/goggle are silent

### §7 Background visibility bump
Shutter, shelving, pegboard (and their contents), floor line and seams all
raised one notch — `#141312–#181613` range up to `#1c1915–#242019` — brightness
only, no new detail or color.

### §8 New sprite manifest
All seven maps (SIT, TINKER A/B, NAP, GLANCE, GOGGLE ADJUST, STRETCH+YAWN)
added exactly as row-edits on the v0.1 BASE map, plus composed variants
(`sitMid`, `glanceSit`, `stretchSit`, …) so poses combine with sway and rare
moments without new artwork.

## How it's put together

| File | Role |
|---|---|
| `src/geometry.js` | **new** — every scene coordinate (perches, crate seat, toolbox, anchors, walk zones) shared by UI and engine |
| `src/creature.js` | **new** — the whole creature brain, extracted out of `Garage.jsx` |
| `src/sprites.js` | reworked around reusable edit-sets; `variant()` now merges multiple edit-sets for composed poses |
| `src/lesson.js` | the ten lessons + `nextLesson()` shuffle-bag |
| `src/audio.js` | four new procedural sfx |
| `src/Garage.jsx` | UI only now: wires the engine, per-lesson state, toolbox + z-glyph elements, brightness bump |

The engine's core idea: **everything the creature does is a sequence of small
typed steps** (`wait`, `move`, `arc`, `pose`, `tinker`, `call`) run by one
step machine inside a single rAF loop. The idle brain just enqueues new
sequences (an activity or a route) whenever the current one finishes, so v0.1's
summon/dismiss logic and v0.2's roaming share one mechanism.

Two details worth knowing:

- **Surface tracking.** Steps can stamp `eng.surface`
  (`floor | crate | ladder | bench | chest`) as they begin or end. When a
  lesson drops, `routeToBench()` builds the shortest route *from whatever
  surface he's on* — including mid-ladder (finish the climb) and mid-hop (the
  in-flight arc is kept as the first step so he lands before rerouting).
- **Rare moments are overlays, not states.** They only start during a
  standing `wait` or seated pose beat with enough time left to fit, and they
  swap the drawn frame without touching the underlying timers — so they can
  never strand the creature or fight the activity system.

## Verification

`npm run build` passes. Verified live in Chrome (dev server):

- Renders with no console errors; brighter-but-still-background silhouettes
- Idle: found him tinkering at the toolbox, correctly positioned and facing it
- `L` from the floor: notice beat → walk → ladder climb → hop → **left**
  anchor → asking, with the shuffle-bag serving different questions each time
- Correct answer → celebrate frames + lamp flare + reveal text
- Escape → he **stays on the bench** (no forced return to floor), then
  shuffles along the bench top per the perch-idle logic
- `L` again *while on the bench*: walks along the bench to the **right**
  anchor, flipped to face the room — no teleport

Not practical to catch in a short interactive session (logic in place, needs
soak time): a chest-top visit, sit/nap on camera, the z-glyph, and the
3–5-minute rare moments. Worth a ~10-minute watch against the acceptance
checklist at the bottom of `SPEC-v0.2.md`.

## Running it

```bash
cd app && npm run dev
```

`L` or the bell drops a lesson; `Esc` or clicking outside the card dismisses.
A dev server is currently running at http://localhost:5199.
