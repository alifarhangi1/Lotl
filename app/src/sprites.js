// Sprite manifest — pixel maps from SPEC-v0.1.md + SPEC-v0.2.md.
// Grid 24×21, rendered at 2× (48×42 px). Maps stay editable as text.

export const PALETTE = {
  K: "#2a2018", // outline
  C: "#ead7b5", // cream
  R: "#c1734d", // rust
  G: "#e8b87a", // amber
  B: "#4a3826", // leather
  E: "#2a2018", // eyes
};

export const GRID_W = 24;
export const GRID_H = 21;
export const SCALE = 2;

const BASE = [
  "....KCCCCCCCCCCCCK......",
  "...KCCCCCCCCCCCCCCK.....",
  "...KBBGGGGBBGGGGBBK.....",
  "...KBBGGGGBBGGGGBBK.....",
  ".RRKCCCCCCCCCCCCCCKRR...",
  "RRRKCCCECCCCCCECCCKRRR..",
  ".RRKCCCECCCCCCECCCKRR...",
  "...KCCCCCCKKCCCCCCK.....",
  "....KCCCCCCCCCCCCK......",
  ".....KRRCCCCCCRRK.......",
  ".....KRCCCCCCCCRK.......",
  "....RKRCCCCCCCCRKR......",
  "....RKRCCCCCCCCRKR......",
  ".....KRCCCCCCCCRK.......",
  ".....KBBBBGGBBBBK.......",
  ".....KRCCCCCCCCRK.......",
  ".....KRRCCCCCCRRKRR.....",
  "......KRRRRRRRRK.RRR....",
  ".......KRRK.KRRK........",
  ".......KRRK.KRRK........",
  "......KRRRK.KRRRK.......",
];

function variant(base, ...editSets) {
  const m = base.slice();
  for (const edits of editSets) {
    for (const k of Object.keys(edits)) m[Number(k)] = edits[k];
  }
  return m;
}

// ---- reusable edit sets (v0.2 sprites compose with each other) ------------

const SWAY_MID = {
  4: "..RKCCCCCCCCCCCCCCKR....",
  5: ".RRKCCCECCCCCCECCCKRR...",
  6: "RRRKCCCECCCCCCECCCKRRR..",
};

const SWAY_DOWN = {
  4: "...KCCCCCCCCCCCCCCK.....",
  5: "..RKCCCECCCCCCECCCKR....",
  6: ".RRKCCCECCCCCCECCCKRR...",
  7: "..RKCCCCCCKKCCCCCCKR....",
};

// seated, legs dangling (SIT rows 17–20)
const SIT_LEGS = {
  17: "......KRRRRRRRRK.RRR....",
  18: ".....KRRRRRRRRRRK.......",
  19: "......KRK....KRK........",
  20: "......KRK....KRK........",
};

// eyes shut (NAP rows 5–6)
const EYES_CLOSED = {
  5: "RRRKCCCCCCCCCCCCCCKRRR..",
  6: ".RRKCCKKCCCCCKKCCCKRR...",
};

// eyes flick one pixel toward the viewer (GLANCE rows 5–6)
const GLANCE_EYES = {
  5: "RRRKCCCCECCCCCCECCKRRR..",
  6: ".RRKCCCCECCCCCCECCKRR...",
};

// hand up, taps the goggles (GOGGLE ADJUST rows 2–3)
const GOGGLE_TAP = {
  2: "...KBBGGGGBBGGGGBBKR....",
  3: "...KBBGGGGBBGGGGBBKR....",
};

// arms up, eyes shut, big yawn (STRETCH rows 5–12)
const STRETCH_BODY = {
  5: "RRRKCCCCCCCCCCCCCCKRRR..",
  6: ".RRKCCKKCCCCCKKCCCKRR...",
  7: "...KCCCCCKKKKCCCCCK.....",
  8: "..R.KCCCCCCCCCCCCK.R....",
  9: "...R.KRRCCCCCCRRK.R.....",
  10: "....RKRCCCCCCCCRKR......",
  11: ".....KRCCCCCCCCRK.......",
  12: ".....KRCCCCCCCCRK.......",
};

// amber wrench, low (TINKER A rows 11–14)
const TINKER_A = {
  11: ".....KRCCCCCCCCRKR......",
  12: ".....KRCCCCCCCCRK.R.....",
  13: ".....KRCCCCCCCCRK.R.....",
  14: ".....KBBBBGGBBBBK..GR...",
};

// amber wrench, up (TINKER B rows 11–12)
const TINKER_B = {
  11: ".....KRCCCCCCCCRKR......",
  12: ".....KRCCCCCCCCRKRG.....",
};

const CLIMB_A = [
  "..RRKRRRRRRRRRRRRKRR....",
  "...KRRRRRRRRRRRRRRK.....",
  "...KBBBBBBBBBBBBBBK.....",
  "...KRRRRRRRRRRRRRRK.....",
  ".RRKRRRRRRRRRRRRRRKRR...",
  "RRRKRRRRRRRRRRRRRRKRRR..",
  ".RRKRRRRRRRRRRRRRRKRR...",
  "...KRRRRRRRRRRRRRRK.....",
  "....KRRRRRRRRRRRRK......",
  ".....KRRRRRRRRRRK.......",
  ".....KRRRRRRRRRRK.......",
  ".....KRRRRRRRRRRK.......",
  ".....KRRRRRRRRRRK.......",
  ".....KRRRRRRRRRRK.......",
  ".....KBBBBBBBBBBK.......",
  ".....KRRRRRRRRRRK.......",
  ".....KRRRRRRRRRRK.......",
  "......KRRRRRRRRK........",
  ".......KRK..KRRK........",
  "............KRRK........",
  "............KRRRK.......",
];

export const SPRITES = {
  idle: BASE,
  idleMid: variant(BASE, SWAY_MID),
  idleDown: variant(BASE, SWAY_DOWN),

  walkA: variant(BASE, {
    18: "......KRRK...KRRK.......",
    19: "......KRRK...KRRK.......",
    20: ".....KRRRK....KRRRK.....",
  }),

  walkB: variant(BASE, {
    18: ".......KRRKKRRK.........",
    19: ".......KRRKKRRK.........",
    20: "......KRRRKKRRRK........",
  }),

  // Not used in this draft's loop — kept for later per spec.
  thinking: variant(BASE, {
    2: "...KCCCCCCCCCCCCCCK.....",
    3: "...KCCCCCCCCCCCCCCK.....",
    5: "RRRKBBGGGGBBGGGGBBKRRR..",
    6: ".RRKBBGGGGBBGGGGBBKRR...",
    7: "...KCCCCCCCKKCCCCCK.....",
  }),

  talking: variant(BASE, {
    8: "....KCCCCCKKCCCCCK......",
    9: ".....KRRCCCCCCRRKR......",
    10: ".....KRCCCCCCCCRKR......",
    11: "....RKRCCCCCCCCRK.......",
    12: "....RKRCCCCCCCCRK.......",
  }),

  celebrating: variant(BASE, {
    7: "...KCCCCCKKKKCCCCCK.....",
    8: "..R.KCCCCCCCCCCCCK.R....",
    9: "...R.KRRCCCCCCRRK.R.....",
    10: "....RKRCCCCCCCCRKR......",
    11: ".....KRCCCCCCCCRK.......",
    12: ".....KRCCCCCCCCRK.......",
  }),

  wrong: variant(BASE, {
    0: "....KCCCCCCCCCCCCKRR....",
    1: "...KCCCCCCCCCCCCCCKR....",
    2: "...KBBGGGGBBGGGGBBKR....",
    3: "...KBBGGGGBBGGGGBBKR....",
    5: "RRRKCCCCCCCCCCCCCCKRRR..",
    6: ".RRKCCEECCCCCEECCCKRR...",
    7: "...KCCCCCKCKCKCCCCK.....",
  }),

  climbA: CLIMB_A,

  climbB: variant(CLIMB_A, {
    0: "....KRRRRRRRRRRRRK......",
    2: ".RRKBBBBBBBBBBBBBBKRR...",
    18: ".......KRRK..KRK........",
    19: ".......KRRK.............",
    20: "......KRRRK.............",
  }),

  // ---- v0.2: idle activities & rare moments -------------------------------

  // seated on the crate, legs dangling — frill-sway continues while seated
  sit: variant(BASE, SIT_LEGS),
  sitMid: variant(BASE, SWAY_MID, SIT_LEGS),
  sitDown: variant(BASE, SWAY_DOWN, SIT_LEGS),

  // napping against the crate: eyes shut, seated
  nap: variant(BASE, EYES_CLOSED, SIT_LEGS),

  tinkerA: variant(BASE, TINKER_A),
  tinkerB: variant(BASE, TINKER_B),

  glance: variant(BASE, GLANCE_EYES),
  glanceSit: variant(BASE, GLANCE_EYES, SIT_LEGS),

  goggle: variant(BASE, GOGGLE_TAP),
  goggleSit: variant(BASE, GOGGLE_TAP, SIT_LEGS),

  stretch: variant(BASE, STRETCH_BODY),
  stretchSit: variant(BASE, STRETCH_BODY, SIT_LEGS),
};

export function drawSprite(ctx, map, scale = SCALE) {
  ctx.clearRect(0, 0, GRID_W * scale, GRID_H * scale);
  map.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === ".") continue;
      ctx.fillStyle = PALETTE[ch];
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  });
}
