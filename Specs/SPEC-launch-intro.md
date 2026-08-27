# SPEC — Launch Command + Intro Animation

Scope: the one-command launch and the browser intro animation only. ASCII art, garage UI redesign, tray icon, license gating, and pegboard are explicitly out of scope — see bottom.

## Flow

1. User runs `npx lotl` (or `lotl`) in terminal
2. Terminal prints `waking up...` instantly (no animation, no ASCII art — just the line)
3. Server starts, registers Stop hook if missing, opens browser to the intro route
4. Browser shows the intro animation (below) — plays in full, every single launch, not skippable
5. Intro resolves into the existing garage UI

## Browser intro animation

**Technical shape:** separate route (e.g. `/intro`), not a component gating the garage app's mount. Server serves this route first; after the animation completes client-side, it navigates to the garage route. Cleaner separation, easier to reason about than conditionally hiding garage UI behind a splash state.

**Layout — stacked vertically, top to bottom, with reasonable margins between each:**
1. "Lotl" headline — colored in Lotl's secondary/border color (orange)
2. Lotl's face only (not full body) — animated:
   - Head bobbing between `head_bob_neutral` and `head_bob_up`
   - Eyes cycling across `eyes_forward`, `eyes_left`, `eyes_right`
3. Progress bar — colored in Lotl's primary/body color (white/cream). Decorative only, does not track real load state. Fills over **3 seconds**, then the intro resolves to the garage UI.

**Playback rules:**
- Plays once per `npx lotl` / `lotl` process launch — not re-triggered by client-side remounts, refreshes, or re-navigation to the intro route within the same running server session
- Not skippable — no click-to-skip, no keypress-to-skip

## Sprite assets

**Location: `IntroAnimation` folder.** All frames referenced by the intro route should be read from there.

5 layered frames (not 6 combined) — head/body frames and eye frames composite independently so bob and eye-look can animate on separate timers:

| File | Purpose |
|---|---|
| `head_bob_neutral` | Resting head position; base frame eyes composite onto |
| `head_bob_up` | Head shifted up ~2-4px from neutral; same canvas size/anchor as neutral |
| `eyes_forward` | Default/rest eye state |
| `eyes_left` | Eyes looking left |
| `eyes_right` | Eyes looking right |

Constraints (already agreed, restated for the build):
- All 5 frames share canvas size and anchor point — no jitter on swap
- Eye overlay must align correctly on both bob frames
- Match existing pixel scale/style from the current sprite

## Out of scope (this spec)

- ASCII/creature art in the terminal — terminal output is text only (`waking up...`)
- Garage UI redesign — untouched, existing screenshot reference stands
- Tray icon / menu-bar presence
- License gating — not applicable, BYOK only
- Pegboard mechanic
