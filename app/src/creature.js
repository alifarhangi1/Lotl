// The creature engine (SPEC-v0.2.md): multi-level roaming over a waypoint
// graph, weighted floor idle activities, rare alive moments, and lesson
// routing from any perch. No pathfinding, no physics — sequences of steps.
//
// Surfaces: "floor" | "crate" | "ladder" | "bench" | "chest".
// Perches (idle destinations): floor, bench, chest. The crate and ladder are
// transient surfaces the routing needs to know about when a lesson drops.

import { SPRITES, drawSprite } from "./sprites.js";
import { sfx } from "./audio.js";
import {
  FLOOR_STAND_Y,
  BENCH_STAND_Y,
  CHEST_STAND_Y,
  LADDER_STAND_X,
  BENCH_ENTER_X,
  PACE_MIN,
  PACE_MAX,
  BENCH_WALK_MIN,
  BENCH_WALK_MAX,
  CHEST_HOP_FLOOR_X,
  CHEST_TOP_X,
  CHEST_WALK_MIN,
  CHEST_WALK_MAX,
  CRATE_SIT_X,
  CRATE_SIT_Y,
  CRATE_APPROACH_X,
  NAP_X,
  TINKER_X,
  LAMP_CX,
  IDLE_LAMP,
  SPR_W,
} from "./geometry.js";

const rand = (a, b) => a + Math.random() * (b - a);

function ease(p) {
  return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
}

const SWAY = ["idle", "idleMid", "idleDown", "idleMid"];
const SIT_SWAY = ["sit", "sitMid", "sitDown", "sitMid"];
const WALK = ["walkA", "walkB"];
const CLIMB = ["climbA", "climbB"];

// rare-moment frame per posture
const RARE = {
  stand: { glance: "glance", goggle: "goggle", stretch: "stretch" },
  sit: { glance: "glanceSit", goggle: "goggleSit", stretch: "stretchSit" },
};

// travel speeds: idle wandering is calm, a summons is brisker (v0.1 values)
const IDLE_WALK = 50;
const IDLE_CLIMB = 85;
const SUMMON_WALK = 150;
const SUMMON_CLIMB = 115;
const BENCH_WALK = 170;

export function createCreature({ canvas, lampEl, glyphEl, setPhase }) {
  const ctx = canvas.getContext("2d");
  const now = () => performance.now() / 1000;
  const t0 = now();

  const eng = {
    state: "auto", // auto | summon | asking | reacting | linger
    x: 320,
    y: FLOOR_STAND_Y,
    flip: false,
    drawn: null,
    surface: "floor",
    seq: [{ type: "wait", dur: 1.5 }],
    i: 0,
    lastFloorAct: null,
    relocateAt: t0 + rand(20, 60),
    rareNext: {
      glance: t0 + rand(90, 180),
      goggle: t0 + rand(90, 180),
      stretch: t0 + rand(90, 180),
    },
    lastRare: -Infinity,
    rareKind: null,
    rareUntil: 0,
    nap: null, // { t0 } while napping — drives the "z" glyph
    reactFrame: null,
    reactT0: 0,
    lamp: { level: IDLE_LAMP, keys: null, t0: 0 },
  };

  function draw(name) {
    if (name === eng.drawn) return;
    eng.drawn = name;
    drawSprite(ctx, SPRITES[name]);
  }

  const sway = (t) => SWAY[Math.floor(t * 2) % 4];
  const sitSway = (t) => SIT_SWAY[Math.floor(t * 2) % 4];

  // ---- lamp ---------------------------------------------------------------

  function lampTo(keys) {
    eng.lamp.keys = keys;
    eng.lamp.t0 = now();
  }

  function updateLamp(t) {
    const L = eng.lamp;
    if (L.keys) {
      const e = t - L.t0;
      const ks = L.keys;
      if (e >= ks[ks.length - 1][0]) {
        L.level = ks[ks.length - 1][1];
        L.keys = null;
      } else {
        for (let i = 0; i < ks.length - 1; i++) {
          if (e >= ks[i][0] && e < ks[i + 1][0]) {
            const p = (e - ks[i][0]) / (ks[i + 1][0] - ks[i][0]);
            L.level = ks[i][1] + (ks[i + 1][1] - ks[i][1]) * p;
            break;
          }
        }
      }
    }
    if (lampEl) lampEl.style.opacity = L.level.toFixed(3);
  }

  // ---- nap "z" glyph ------------------------------------------------------

  function updateGlyph(t) {
    if (!glyphEl) return;
    if (!eng.nap) {
      glyphEl.style.opacity = "0";
      return;
    }
    const phase = (t - eng.nap.t0) % 2; // repeats every ~2s
    const riseT = 1.4;
    if (phase > riseT) {
      glyphEl.style.opacity = "0";
      return;
    }
    const p = phase / riseT;
    const gx = eng.x + (eng.flip ? SPR_W - 30 : 24);
    const gy = eng.y - 8 - p * 4; // drifts up ~4px while fading
    glyphEl.style.opacity = (0.6 * (1 - p)).toFixed(3);
    glyphEl.style.transform = `translate(${gx}px, ${gy}px)`;
  }

  // ---- step machinery -----------------------------------------------------

  function stepInit(st, t) {
    st.t0 = t;
    st.x0 = eng.x;
    st.y0 = eng.y;
    if (st.surface) eng.surface = st.surface;
    if (st.flip !== undefined) eng.flip = st.flip;
    if (st.type === "move") {
      st.x1 = st.to.x ?? eng.x;
      st.y1 = st.to.y ?? eng.y;
      const d = Math.hypot(st.x1 - st.x0, st.y1 - st.y0);
      st.dur = Math.max(0.15, d / st.speed);
      if (st.x1 !== st.x0) eng.flip = st.x1 < st.x0;
      st.sfxNext = 0.12;
    } else if (st.type === "arc") {
      st.x1 = st.to.x;
      st.y1 = st.to.y;
      if (st.x1 !== st.x0) eng.flip = st.x1 < st.x0;
    } else if (st.type === "tinker") {
      st.frame = "tinkerA";
      st.flipAt = rand(0.3, 0.5);
    } else if (st.type === "pose") {
      if (st.kind === "sit") sfx.sit();
      if (st.kind === "nap") eng.nap = { t0: t };
    }
  }

  function stepUpdate(st, t) {
    const e = t - st.t0;
    switch (st.type) {
      case "wait":
        return { frame: sway(t), done: e >= st.dur, overlay: "stand" };
      case "move": {
        const p = ease(Math.min(1, e / st.dur));
        eng.x = st.x0 + (st.x1 - st.x0) * p;
        eng.y = st.y0 + (st.y1 - st.y0) * p;
        if (st.sfx && e >= st.sfxNext) {
          st.sfxNext += st.sfx === "walk" ? 0.28 : 0.3;
          sfx[st.sfx]();
        }
        return { frame: st.frames[Math.floor(e * 8) % 2], done: e >= st.dur };
      }
      case "arc": {
        const p = Math.min(1, e / st.dur);
        const pe = ease(p);
        eng.x = st.x0 + (st.x1 - st.x0) * pe;
        eng.y = st.y0 + (st.y1 - st.y0) * pe - st.lift * Math.sin(p * Math.PI);
        if (p >= 1 && !st.landed) {
          st.landed = true;
          sfx.hop();
        }
        return { frame: "idle", done: p >= 1 };
      }
      case "pose": {
        if (st.kind === "sit")
          return { frame: sitSway(t), done: e >= st.dur, overlay: "sit" };
        if (st.kind === "nap") return { frame: "nap", done: e >= st.dur };
        if (st.kind === "talk")
          return {
            frame: Math.floor(t * 3) % 3 === 2 ? "idle" : "talking",
            done: e >= st.dur,
          };
        if (st.kind === "celebrate") return { frame: "celebrating", done: e >= st.dur };
        return { frame: "idle", done: e >= st.dur }; // "wake"
      }
      case "tinker": {
        // ~2–3fps with an occasional skipped beat — never metronomic
        if (e >= st.flipAt) {
          st.frame = st.frame === "tinkerA" ? "tinkerB" : "tinkerA";
          st.flipAt =
            e + rand(0.3, 0.5) + (Math.random() < 0.18 ? rand(0.25, 0.5) : 0);
          if (Math.random() < 0.85) sfx.tick();
        }
        return { frame: st.frame, done: e >= st.dur };
      }
      case "call":
        st.fn();
        return { frame: null, done: true };
      default:
        return { frame: null, done: true };
    }
  }

  // returns true when the sequence is exhausted
  function runSeq(t) {
    const st = eng.seq[eng.i];
    if (!st) return true;
    if (st.t0 === undefined) stepInit(st, t);
    const r = stepUpdate(st, t);
    let frame = r.frame;
    if (eng.rareKind) {
      if (t >= eng.rareUntil) eng.rareKind = null;
      else if (r.overlay) frame = RARE[r.overlay][eng.rareKind];
    }
    if (frame) draw(frame);
    if (r.done) {
      if (st.surfaceEnd) eng.surface = st.surfaceEnd;
      if (st.type === "pose" && st.kind === "nap") eng.nap = null;
      eng.i++;
    }
    return false;
  }

  // ---- route segments (the waypoint graph's edges) ------------------------

  function segFloorToBench(walkSpeed, climbSpeed) {
    return [
      { type: "move", to: { x: LADDER_STAND_X }, speed: walkSpeed, frames: WALK, sfx: "walk" },
      { type: "move", to: { y: BENCH_STAND_Y }, speed: climbSpeed, frames: CLIMB, sfx: "climb", surface: "ladder" },
      { type: "arc", to: { x: BENCH_ENTER_X, y: BENCH_STAND_Y }, dur: 0.5, lift: 26, surface: "bench" },
    ];
  }

  function segBenchToFloor(walkSpeed, climbSpeed) {
    return [
      { type: "move", to: { x: BENCH_ENTER_X }, speed: walkSpeed, frames: WALK, sfx: "walk" },
      { type: "arc", to: { x: LADDER_STAND_X, y: BENCH_STAND_Y }, dur: 0.5, lift: 26, surface: "ladder" },
      { type: "move", to: { y: FLOOR_STAND_Y }, speed: climbSpeed, frames: CLIMB, sfx: "climb", surfaceEnd: "floor" },
    ];
  }

  function segFloorToChest(walkSpeed) {
    return [
      { type: "move", to: { x: CHEST_HOP_FLOOR_X }, speed: walkSpeed, frames: WALK, sfx: "walk" },
      { type: "arc", to: { x: CHEST_TOP_X, y: CHEST_STAND_Y }, dur: 0.6, lift: 24, surface: "chest" },
    ];
  }

  function segChestToFloor(walkSpeed) {
    return [
      { type: "move", to: { x: CHEST_TOP_X }, speed: walkSpeed, frames: WALK, sfx: "walk" },
      { type: "arc", to: { x: CHEST_HOP_FLOOR_X, y: FLOOR_STAND_Y }, dur: 0.55, lift: 20, surface: "floor" },
    ];
  }

  function segCrateToFloor() {
    return [
      { type: "arc", to: { x: CRATE_APPROACH_X, y: FLOOR_STAND_Y }, dur: 0.45, lift: 18, surface: "floor" },
    ];
  }

  function routeToPerch(dest) {
    const paceIn = {
      type: "move",
      to: { x: rand(PACE_MIN, PACE_MAX - 200) },
      speed: IDLE_WALK,
      frames: WALK,
      sfx: "walk",
    };
    if (eng.surface === "floor") {
      if (dest === "bench") return segFloorToBench(IDLE_WALK, IDLE_CLIMB);
      if (dest === "chest") return segFloorToChest(IDLE_WALK);
    }
    if (eng.surface === "bench") {
      if (dest === "floor") return [...segBenchToFloor(IDLE_WALK, IDLE_CLIMB), paceIn];
      if (dest === "chest") return [...segBenchToFloor(IDLE_WALK, IDLE_CLIMB), ...segFloorToChest(IDLE_WALK)];
    }
    if (eng.surface === "chest") {
      if (dest === "floor") return segChestToFloor(IDLE_WALK);
      if (dest === "bench") return [...segChestToFloor(IDLE_WALK), ...segFloorToBench(IDLE_WALK, IDLE_CLIMB)];
    }
    return [{ type: "wait", dur: rand(2, 5) }];
  }

  // ---- idle brain ---------------------------------------------------------

  function pickPerch() {
    const r = Math.random();
    if (r < 0.58) return "floor";
    return r < 0.79 ? "chest" : "bench";
  }

  const FLOOR_ACTS = [
    ["stand", 20],
    ["pace", 20],
    ["sit", 25],
    ["tinker", 20],
    ["nap", 15],
  ];

  function pickFloorActivity() {
    // weighted, never the same activity twice in a row
    for (;;) {
      let r = Math.random() * 100;
      for (const [name, w] of FLOOR_ACTS) {
        r -= w;
        if (r < 0) {
          if (name !== eng.lastFloorAct) return name;
          break;
        }
      }
    }
  }

  function buildFloorActivity(act) {
    switch (act) {
      case "stand":
        return [{ type: "wait", dur: rand(3, 8) }];
      case "pace": {
        let target;
        do {
          target = PACE_MIN + Math.random() * (PACE_MAX - PACE_MIN);
        } while (Math.abs(target - eng.x) < 80);
        const long = Math.random() < 0.22;
        return [
          { type: "move", to: { x: target }, speed: 45, frames: WALK, sfx: "walk" },
          { type: "wait", dur: long ? rand(6, 12) : rand(2, 5) },
        ];
      }
      case "sit":
        return [
          { type: "move", to: { x: CRATE_APPROACH_X }, speed: 45, frames: WALK, sfx: "walk" },
          { type: "arc", to: { x: CRATE_SIT_X, y: CRATE_SIT_Y }, dur: 0.45, lift: 22, surface: "crate" },
          { type: "pose", kind: "sit", dur: rand(8, 20), flip: false },
          ...segCrateToFloor(),
          { type: "wait", dur: 1 },
        ];
      case "tinker":
        return [
          { type: "move", to: { x: TINKER_X }, speed: 45, frames: WALK, sfx: "walk" },
          { type: "tinker", dur: rand(6, 15), flip: true },
          { type: "wait", dur: 0.8, flip: false },
        ];
      case "nap":
        return [
          { type: "move", to: { x: NAP_X }, speed: 45, frames: WALK, sfx: "walk" },
          { type: "pose", kind: "nap", dur: rand(15, 40), flip: false },
          { type: "pose", kind: "wake", dur: 0.6 },
          { type: "wait", dur: 0.8 },
        ];
      default:
        return [{ type: "wait", dur: 2 }];
    }
  }

  function buildPerchIdle() {
    // small shuffles and sways on the bench / chest top
    const [min, max] =
      eng.surface === "bench"
        ? [BENCH_WALK_MIN, BENCH_WALK_MAX]
        : [CHEST_WALK_MIN, CHEST_WALK_MAX];
    if (Math.random() < 0.5) return [{ type: "wait", dur: rand(3, 7) }];
    let target;
    do {
      target = rand(min, max);
    } while (Math.abs(target - eng.x) < 24);
    return [
      { type: "move", to: { x: target }, speed: 40, frames: WALK, sfx: "walk" },
      { type: "wait", dur: rand(2, 5) },
    ];
  }

  function chooseNext(t) {
    eng.i = 0;
    if (t >= eng.relocateAt) {
      // roughly every 20–60s he MAY decide to relocate; picking the perch
      // he's already on means he decided to stay
      eng.relocateAt = t + rand(20, 60);
      const dest = pickPerch();
      if (dest !== eng.surface) {
        eng.seq = routeToPerch(dest);
        return;
      }
    }
    if (eng.surface === "floor") {
      const act = pickFloorActivity();
      eng.lastFloorAct = act;
      eng.seq = buildFloorActivity(act);
    } else {
      eng.seq = buildPerchIdle();
    }
  }

  // ---- rare alive moments -------------------------------------------------

  function maybeRare(t) {
    if (eng.rareKind) return;
    if (t - eng.lastRare < 30) return; // never two within 30s
    const st = eng.seq[eng.i];
    if (!st || st.t0 === undefined) return;
    const seated = st.type === "pose" && st.kind === "sit";
    if (st.type !== "wait" && !seated) return;
    for (const k of ["glance", "goggle", "stretch"]) {
      if (t < eng.rareNext[k]) continue;
      const dur = k === "glance" ? rand(0.8, 1.5) : k === "goggle" ? rand(0.9, 1.1) : 1.5;
      if (st.t0 + st.dur - t < dur + 0.3) continue; // wouldn't fit this beat
      eng.rareKind = k;
      eng.rareUntil = t + dur;
      eng.lastRare = t;
      eng.rareNext[k] = t + rand(180, 300);
      if (k === "stretch") sfx.exhale();
      return;
    }
  }

  // ---- lesson routing (from WHEREVER he currently is) ---------------------

  function routeToBench(anchorX) {
    const steps = [];
    switch (eng.surface) {
      case "crate":
        steps.push(...segCrateToFloor(), ...segFloorToBench(SUMMON_WALK, SUMMON_CLIMB));
        break;
      case "chest":
        steps.push(
          { type: "move", to: { x: CHEST_TOP_X }, speed: SUMMON_WALK, frames: WALK, sfx: "walk" },
          { type: "arc", to: { x: CHEST_HOP_FLOOR_X, y: FLOOR_STAND_Y }, dur: 0.5, lift: 20, surface: "floor" },
          ...segFloorToBench(SUMMON_WALK, SUMMON_CLIMB)
        );
        break;
      case "ladder":
        steps.push(
          { type: "move", to: { y: BENCH_STAND_Y }, speed: SUMMON_CLIMB, frames: CLIMB, sfx: "climb" },
          { type: "arc", to: { x: BENCH_ENTER_X, y: BENCH_STAND_Y }, dur: 0.5, lift: 26, surface: "bench" }
        );
        break;
      case "floor":
        steps.push(...segFloorToBench(SUMMON_WALK, SUMMON_CLIMB));
        break;
      // "bench": nothing to do but walk
    }
    steps.push({ type: "move", to: { x: anchorX }, speed: BENCH_WALK, frames: WALK, sfx: "walk" });
    return steps;
  }

  // ---- main loop ----------------------------------------------------------

  let raf;
  function loop() {
    const t = now();
    switch (eng.state) {
      case "auto":
        maybeRare(t);
        if (runSeq(t)) chooseNext(t);
        break;
      case "summon":
        runSeq(t);
        break;
      case "asking":
        // mostly talking, brief closed-mouth beats
        draw(Math.floor(t * 3) % 3 === 2 ? "idle" : "talking");
        break;
      case "reacting":
        draw(eng.reactFrame);
        break;
      case "linger":
        draw(sway(t));
        break;
    }

    updateLamp(t);
    updateGlyph(t);

    // tiny hop while celebrating — light is the feedback, this is the body
    const bounce =
      eng.drawn === "celebrating" ? -3 * Math.abs(Math.sin((t - eng.reactT0) * 7)) : 0;
    canvas.style.transform = `translate(${eng.x}px, ${eng.y + bounce}px) scaleX(${
      eng.flip ? -1 : 1
    })`;

    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);

  // ---- public API ---------------------------------------------------------

  return {
    startLesson(anchorX) {
      if (eng.state !== "auto") return;
      eng.rareKind = null;
      const steps = [];
      const cur = eng.seq[eng.i];
      const napping = eng.nap !== null;
      eng.nap = null;
      // mid-hop: let the arc land first so position and surface stay honest
      if (cur && cur.type === "arc" && cur.t0 !== undefined) steps.push(cur);
      // napping: he wakes (brief base-idle frame) before routing to the bench
      if (napping) steps.push({ type: "pose", kind: "wake", dur: 0.5 });
      else steps.push({ type: "wait", dur: 0.6 }); // NOTICE beat
      steps.push(...routeToBench(anchorX));
      steps.push({
        type: "call",
        fn: () => {
          eng.state = "asking";
          eng.flip = anchorX > LAMP_CX; // face the room from either side
          setPhase("asking");
        },
      });
      eng.seq = steps;
      eng.i = 0;
      eng.state = "summon";
    },

    react(kind) {
      eng.reactFrame = kind === "correct" ? "celebrating" : "wrong";
      eng.reactT0 = now();
      eng.state = "reacting";
      if (kind === "correct") {
        lampTo([
          [0, IDLE_LAMP],
          [0.25, 0.14],
          [1.5, 0.08],
        ]);
      } else {
        lampTo([
          [0, IDLE_LAMP],
          [0.15, 0.03],
          [0.8, IDLE_LAMP],
        ]);
      }
    },

    linger() {
      eng.state = "linger";
    },

    // A standalone celebration (unlock sequence) — plays wherever he is,
    // then idle life resumes.
    celebrate(dur = 2.4) {
      if (eng.state !== "auto") return;
      eng.rareKind = null;
      eng.nap = null;
      eng.reactT0 = now();
      eng.seq = [
        { type: "pose", kind: "celebrate", dur },
        { type: "wait", dur: 1 },
      ];
      eng.i = 0;
    },

    // Walk to a floor spot and gesture at it (talking sprite) — used for the
    // keyless setup panel (SPEC-v0.3.1.md). Idle life resumes after.
    pointAt(x) {
      if (eng.state !== "auto") return;
      eng.rareKind = null;
      eng.nap = null;
      const steps = [];
      const cur = eng.seq[eng.i];
      if (cur && cur.type === "arc" && cur.t0 !== undefined) steps.push(cur);
      switch (eng.surface) {
        case "crate":
          steps.push(...segCrateToFloor());
          break;
        case "chest":
          steps.push(...segChestToFloor(IDLE_WALK));
          break;
        case "bench":
          steps.push(...segBenchToFloor(IDLE_WALK, IDLE_CLIMB));
          break;
        case "ladder":
          steps.push({
            type: "move",
            to: { y: FLOOR_STAND_Y },
            speed: IDLE_CLIMB,
            frames: CLIMB,
            sfx: "climb",
            surfaceEnd: "floor",
          });
          break;
      }
      steps.push(
        { type: "move", to: { x }, speed: 60, frames: WALK, sfx: "walk" },
        { type: "pose", kind: "talk", dur: 2.6, flip: false },
        { type: "wait", dur: 1 }
      );
      eng.seq = steps;
      eng.i = 0;
    },

    dismiss() {
      // he does NOT have to return to the floor — resume idle life on the
      // bench; the relocation clock decides when (and whether) he wanders off
      eng.state = "auto";
      eng.seq = [{ type: "wait", dur: rand(1.5, 3) }];
      eng.i = 0;
      eng.relocateAt = Math.min(eng.relocateAt, now() + rand(5, 35));
      lampTo([
        [0, eng.lamp.level],
        [0.8, IDLE_LAMP],
      ]);
    },

    destroy() {
      cancelAnimationFrame(raf);
    },
  };
}
