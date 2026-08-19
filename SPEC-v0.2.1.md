# Lotl — v0.2.1 Patch Spec: "Visibility, Music Modes, Dismiss Gating"

## Position

Patch on top of v0.1/v0.2. Three fixes driven by using the running build.
Design language rules still in force — with one amendment to the visibility
philosophy below.

## 1. Visibility pass (the big one)

Problem: the habitat reads as void. Props and structure are so dark the
creature appears to float in empty black (see screenshot reference from
2026-07-19). The avatar must remain the brightest, central focus — but the
habitat must be readable at a glance. Felt first, seen second — but SEEN.

Changes:

- **Props and structure up two notches** from current values: shelving,
  pegboard, shutter, ladder, bell, crate, toolbox, floor line move to roughly
  the **#2a251d–#332c22** range. Objects should be identifiable without
  squinting on a normal-brightness screen.
- **Bench and lesson-card surfaces**: raise fills one notch (bench card to
  ~#181510, card borders to ~#3a3227) so the furniture reads as solid
  objects, not outlines in the dark.
- **Ambient warm fill**: add a very subtle radial warm tint centered on the
  scene (amber at 2–3% opacity, wide) so the room reads as dimly lamp-lit
  rather than as objects floating in a vacuum. This is atmosphere, not a
  spotlight — if it's noticeable as a gradient, it's too strong.
- **Layout recomposition**: move the workbench to true center of the scene
  width. Move the floor toolbox from the far-left cluster toward the
  center-left floor area, clearly visible near the creature's main pacing
  ground. The left edge must not own all the furniture; spread the room.
- **Hierarchy check (acceptance rule)**: squint test — at a squint, the
  brightest things in order must be: (1) the creature, (2) the active
  lesson surfaces under the lamp, (3) props, (4) background silhouettes.
  If a prop competes with the creature, the prop goes darker, not the
  creature brighter.
- Still NO new colors. Brightness and warm-tint only.

## 2. Music modes

Two procedural Tone.js loops sharing the same instrument palette and warmth:

- **workshop** (existing): calm, sparse, ~70–85 BPM. Default.
- **focus** (new): faster and more rhythmic, ~110–120 BPM, steady pulse,
  more forward motion — stimulating but still warm and lo-fi. NOT energetic
  chiptune-game music; think late-night deep-work playlist rendered in
  8-bit. Same volume ceiling as workshop.

UI: a small toggle immediately beside the mute icon in the top bar, cycling
workshop ↔ focus. Minimal — a two-state icon or single word, muted gray,
amber on the active/hover state. No settings page, no third mode. Mode
switch crossfades over ~1s (no hard cut). Mute continues to kill everything
regardless of mode.

## 3. Dismiss gating on keypress

- **Before the user answers**: keyboard input does NOT dismiss or affect the
  lesson card (except existing intentional controls). A stray keystroke —
  e.g. typing into the terminal next door with the wrong window focused —
  must never nuke an unanswered question. Esc is also inert pre-answer.
- **After the user answers** (reveal visible): ANY key dismisses the card,
  in addition to the existing dismiss arrow, click-outside, and Esc.
  Creature proceeds per normal post-lesson behavior.
- L key / bell remain the lesson trigger and are exempt from the above.

## Acceptance checklist

- [ ] Squint test passes: creature > lit lesson surfaces > props >
      silhouettes, in that order
- [ ] All props identifiable at a glance at normal screen brightness;
      screenshot comparison against 2026-07-19 reference shows clear
      improvement
- [ ] Workbench centered; toolbox visible near main pacing ground; furniture
      no longer clustered on the left edge
- [ ] Ambient fill present but not perceivable as a gradient
- [ ] Music toggle sits beside mute; two modes crossfade; focus mode is
      noticeably more driving yet still warm/lo-fi; mute kills both
- [ ] Pre-answer: random keys and Esc do nothing to the card
- [ ] Post-answer: any key dismisses; arrow/click/Esc still work
- [ ] No new colors anywhere; palette unchanged

## 4. Addendum: fullscreen

A fullscreen toggle button in the top bar (standard Fullscreen API), near the
mute/music controls. Small expand icon, muted gray, amber on hover. Esc exits
fullscreen per browser default — ensure this does NOT collide with the lesson
Esc rules (fullscreen-exit takes precedence when active; lesson Esc behavior
unchanged otherwise).

## 5. Addendum: third music mode — "hyper"

Amends section 2 (was two modes; now three, and three is the hard cap).

- **hyper** (new): fast, bright, maximally stimulating chiptune — Mario-
  energy IS the target here, unlike the other modes. Uptempo (~140+ BPM),
  bouncy, melodic. Still built from the same instrument palette so it sounds
  like Lotl's world at triple caffeine, not a different game.
- Toggle becomes a 3-state cycle: workshop → focus → hyper → workshop.
  Same crossfade, same volume ceiling, mute kills all three.

Checklist additions:
- [ ] Fullscreen toggle works; Esc exits fullscreen without breaking lesson
      Esc gating
- [ ] Three music modes cycle with crossfade; hyper is unmistakably high-
      energy but shares the instrument palette

## 6. Addendum: window-resize responsiveness

The scene must handle window resizes gracefully, from ~1000px wide up to
fullscreen. Layout scales/recomposes sanely; creature waypoints and perch
anchors recompute on resize (he must never end up floating or inside a
prop); lesson cards never overlap props at narrower widths; sprites scale in
integer multiples only (2x, 3x) to stay crisp.

Checklist addition:
- [ ] Resize + fullscreen transitions leave the creature on a valid perch and
      the layout uncluttered at all supported widths
