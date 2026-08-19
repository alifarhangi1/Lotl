// Scene geometry — single source of truth for CSS + creature math
// (SPEC-v0.2.md adds the tool-chest and bench-top perches, the crate seat,
// the floor toolbox, and three lesson anchors on the bench).

import { GRID_W, GRID_H, SCALE } from "./sprites.js";

export const STAGE_W = 960;
export const STAGE_H = 640;
export const FLOOR_Y = 584;

export const SPR_W = GRID_W * SCALE; // 48
export const SPR_H = GRID_H * SCALE; // 42

// v0.3.1 recomposition: the bench is the heart of the room — enlarged and at
// true horizontal center (90 + 780 + 90 = 960); ladder re-anchors to its edge
export const BENCH = { left: 90, top: 200, width: 780 };
export const BENCH_RIGHT = BENCH.left + BENCH.width;
export const BENCH_HEIGHT = 134; // min-height of the card (was 96)
export const LADDER = { left: BENCH.left - 50, width: 26, top: BENCH.top, bottom: FLOOR_Y };
// v0.2.1 recomposition: the left edge must not own all the furniture —
// chest lives right of center, toolbox sits in the main pacing ground
export const CHEST = { left: 640, top: 500, width: 202 };
export const CRATE = { left: 48, top: FLOOR_Y - 21, width: 26, height: 20 };
export const TOOLBOX = { left: 330, top: FLOOR_Y - 16, width: 24, height: 16 };

export const FLOOR_STAND_Y = FLOOR_Y - SPR_H;
export const BENCH_STAND_Y = BENCH.top - SPR_H;
export const CHEST_STAND_Y = CHEST.top - SPR_H;

export const LADDER_STAND_X = LADDER.left + LADDER.width / 2 - SPR_W / 2;
export const BENCH_ENTER_X = BENCH.left + 16;

// pacing zone on the floor
export const PACE_MIN = 140;
export const PACE_MAX = 810;

// bench-top idle walking range
export const BENCH_WALK_MIN = BENCH_ENTER_X;
export const BENCH_WALK_MAX = BENCH_RIGHT - 78;

// chest-top perch: hop on/off at the right edge, shuffle within the top
export const CHEST_HOP_FLOOR_X = CHEST.left + CHEST.width - 4;
export const CHEST_TOP_X = CHEST.left + CHEST.width - SPR_W - 6;
export const CHEST_WALK_MIN = CHEST.left + 6;
export const CHEST_WALK_MAX = CHEST_TOP_X;

// crate seat — sprite rows 19–20 (dangling legs) hang past the crate top
export const CRATE_SIT_X = CRATE.left + CRATE.width / 2 - 22;
export const CRATE_SIT_Y = CRATE.top - 38;
export const CRATE_APPROACH_X = 90;

// nap spot, leaning against the crate's left side
export const NAP_X = 14;

// tinkering happens to the right of the toolbox, facing it
export const TINKER_X = TOOLBOX.left + 16;

// three lesson anchors on the bench top edge (left third, center, right third)
export const BENCH_ANCHORS = [
  BENCH.left + 60,
  BENCH.left + BENCH.width / 2 - SPR_W / 2,
  BENCH_RIGHT - 78,
];

export const LAMP_CX = BENCH.left + BENCH.width / 2;
export const IDLE_LAMP = 0.05;

// keyless onboarding (SPEC-v0.3.1.md): the padlock clasped on the bench's
// front face, dead center, and the two-path setup panel it opens
export const PADLOCK = { left: LAMP_CX - 11, top: BENCH.top + BENCH_HEIGHT - 14 };
export const SETUP_PANEL = { left: 372, top: 348, width: 264 };
export const SETUP_POINT_X = SETUP_PANEL.left - 56;
