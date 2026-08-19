# Lotl v0.2.1 — patch build notes

Implements all three sections of `SPEC-v0.2.1.md` on top of v0.2.

## §1 Visibility pass

- **Props and structure up two notches** into the `#2a251d–#332c22` range:
  ladder, crate, bell, bulb, bench legs, floor line and seams at the upper
  end; shutter, shelving, and pegboard (the background silhouettes) at the
  lower end so the squint order stays creature > lit surfaces > props >
  silhouettes.
- **Surfaces up one notch**: bench and chest fills to `#181510`, sign to
  `#14120e`, answer buttons to `#14110c`; all card/furniture borders to
  `#3a3227`.
- **Ambient warm fill**: one wide radial amber tint (2.8 % peak, fading to
  nothing by 70 %) centered slightly above mid-scene — reads as dim lamp
  light, not a gradient.
- **Layout recomposition**: the workbench was already at true center
  (125 + 710 + 125 = 960), so the real work was spreading the furniture —
  tool chest moved from x = 170 to x = 640 (right of center), floor toolbox
  from x = 112 to x = 330 (center-left, in the creature's main pacing
  ground). Crate and ladder stay left; the room is no longer left-loaded.
  All perch/hop waypoints live in `geometry.js`, so the creature's routes
  followed the furniture automatically.
- No new colors — brightness and warm tint only.

## §2 Music modes

`audio.js` now builds **both** loops at startup, each into its own
`Tone.Gain` feeding the shared −18 dB music bus:

- **workshop** — the existing 78 BPM sparse loop, unchanged.
- **focus** — 114 BPM, same triangle lead + square bass palette, plus a very
  quiet band-passed noise tick (whisper on the beat, accent off-beat). The
  bass runs pumping eighth notes over a 4-bar A-dorian progression; the lead
  is syncopated but sparse. Late-night deep-work, not game music.

`setMusicMode()` crossfades the two gains over 1 s and glides the transport
BPM at the same time — no hard cut. The toggle is a single lowercase word
(`workshop`/`focus`) beside the mute icon: muted gray, amber on hover. Mute
still operates at the destination, so it kills both modes.

## §3 Dismiss gating

The keydown handler now checks phase:

- **Pre-answer** (`summon`/`asking`): every key including Esc is ignored — a
  stray keystroke can't nuke an unanswered question.
- **Post-answer** (`reacting`/`linger`): any key dismisses. Modifier-only
  presses (Shift/Ctrl/Alt/Cmd) and shortcut chords (e.g. ⌘C copying the
  reveal) are excluded.
- `L` stays the trigger and is exempt from both rules. Pointer dismissal
  (arrow, click-outside) is unchanged in all phases.

## §4 Fullscreen (addendum)

Expand/compress icon button between the music toggle and mute — muted gray,
amber on hover. It fullscreens the whole document, so the app simply centers
on the black page. In fullscreen, the key handler yields Esc entirely to the
browser's fullscreen-exit (`if Escape && fullscreenElement → return`), so it
can never double as a post-answer dismiss; all other lesson key rules are
unchanged.

## §5 Third music mode — "hyper" (addendum)

Third gain node on the same −18 dB music bus; the toggle now cycles
workshop → focus → hyper. Hyper runs at 144 BPM from the same palette:
triangle lead playing staccato 16th-note arpeggio figures, square bass
bouncing octaves in eighths, and a brighter, busier hat — Mario energy,
same instruments. Crossfade and BPM glide are the same 1 s ramps; mute
still kills everything at the destination.

## §6 Window-resize responsiveness (addendum)

The scene keeps its internal 960×640 coordinate system and scales **as a
whole** in half-steps (1×, 1.5×, 2×, …) — the largest that fits the window.
Because base sprite pixels are 2 px, every half-step renders sprites at an
exact integer pixel size (2x, 3x, 4x…), so they stay crisp; and because
nothing inside the scene ever moves relative to anything else, waypoints,
perch anchors, and card layout are valid at every size by construction — the
creature can't end up floating or inside a prop, and cards can't overlap
props at any width. A resize/fullscreenchange listener recomputes the scale;
the app frame and stage wrapper size to `960 × scale`.

Note: 1.5× needs roughly a 1470×1070 window, so on a 982-px-tall laptop
display everything correctly stays at 1× — larger scales appear on taller
monitors.

## Verification

`npm run build` passes; no console errors. Verified live in Chrome:

- Ladder, shelving, shutter, crate, toolbox, floor line all identifiable at
  a glance; creature still clearly the brightest element (squint test ok)
- Chest right of center, toolbox beside the pacing ground (found him
  tinkering there), bench centered
- With the question card up: `x` and `Esc` both left it untouched
- After answering: reveal shown, then a single `x` dismissed the card and he
  lingered on the bench
- Mode toggle flips workshop ↔ focus beside the mute icon, amber on hover

Addenda verification (also live in Chrome):

- Fullscreen button enters/exits; icon flips expand ↔ compress; app centers
  on the black page; after the round-trip the creature was still validly
  perched (on the chest top, as it happened)
- Automation-injected Esc cannot trigger Chrome's native fullscreen exit
  (browser security), so the Esc-exits-fullscreen path itself needs one
  manual keypress to confirm; the app-side guard is in place either way
- Music toggle cycles workshop → focus → hyper → workshop; hyper's energy
  should be judged by ear like the other modes
- Window resized to 1280×920 and to fullscreen: layout centered and intact
  at 1×, no errors; this display is too short for 1.5×, which is the
  intended behavior

One note from testing: the Chrome window being occluded throttles
`requestAnimationFrame`, freezing the creature between interactions — that's
browser power-saving, not an app bug; he resumes instantly on focus. The
audible qualities of focus mode (driving-but-warm) and the 1 s crossfade are
implemented per spec but should be judged by ear.
