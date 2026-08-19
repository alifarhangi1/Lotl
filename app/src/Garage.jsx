import { useEffect, useRef, useState } from "react";
import { createCreature } from "./creature.js";
import { LESSONS, nextLesson } from "./lesson.js";
import {
  ensureAudio,
  sfx,
  setMuted,
  getMuted,
  setMusicMode,
  getMusicMode,
} from "./audio.js";
import {
  STAGE_W,
  STAGE_H,
  FLOOR_Y,
  SPR_W,
  SPR_H,
  BENCH,
  BENCH_RIGHT,
  LADDER,
  CHEST,
  CRATE,
  TOOLBOX,
  BENCH_ANCHORS,
  LAMP_CX,
  IDLE_LAMP,
  BENCH_HEIGHT,
  PADLOCK,
  SETUP_PANEL,
  SETUP_POINT_X,
} from "./geometry.js";

const SERVER = "http://127.0.0.1:4321";

const AI_PROMPT =
  "If ~/.lotl/.env already exists, just open it for me to edit. Otherwise create it containing the line ANTHROPIC_API_KEY= (leave the value empty) and open the file for me to fill in.";

function PadlockIcon({ open }) {
  return (
    <svg width="22" height="26" viewBox="0 0 11 13" shapeRendering="crispEdges">
      {open ? (
        <path
          d="M3 5V3.5C3 2 4 1 5.5 1S8 2 8 3.5"
          fill="none"
          stroke="#4a3826"
          strokeWidth="1.4"
          transform="rotate(-38 3 5)"
        />
      ) : (
        <path d="M3 5V3.5C3 2 4 1 5.5 1S8 2 8 3.5V5" fill="none" stroke="#4a3826" strokeWidth="1.4" />
      )}
      <rect x="2" y="5" width="7" height="6" fill="#332c22" stroke="#2a2018" strokeWidth="0.6" />
      <rect x="5" y="7" width="1" height="2" fill="#e8b87a" />
    </svg>
  );
}

function CopyIcon({ done }) {
  return done ? (
    <svg width="11" height="11" viewBox="0 0 11 11">
      <path d="M2 6l2.5 2.5L9 3" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  ) : (
    <svg width="11" height="11" viewBox="0 0 11 11">
      <rect x="3.5" y="3.5" width="6" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path d="M7.5 2.5h-4a1 1 0 0 0-1 1v4" fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export default function Garage() {
  // phase: idle | summon | asking | reacting | linger
  const [phase, setPhase] = useState("idle");
  const [lesson, setLesson] = useState(LESSONS[0]);
  const [result, setResult] = useState(null); // null | 'correct' | 'wrong'
  const [chosen, setChosen] = useState(null);
  const [muted, setMutedState] = useState(getMuted());
  const [musicMode, setMusicModeState] = useState(getMusicMode());
  const [bellRung, setBellRung] = useState(false);
  const [scale, setScale] = useState(1);
  const [isFs, setIsFs] = useState(false);
  const [server, setServer] = useState({
    connected: false,
    keyed: true,
    keyRejected: false,
    setupShown: true,
  });
  const [panelOpen, setPanelOpen] = useState(false);
  const [padlockHover, setPadlockHover] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [waitingLong, setWaitingLong] = useState(false);
  const [tabCostUsd, setTabCostUsd] = useState(0);
  const [allTimeCostUsd, setAllTimeCostUsd] = useState(0);
  const [costVisible, setCostVisible] = useState(false);
  const [costHover, setCostHover] = useState(false);
  const autoOpenedRef = useRef(false);
  const prevKeyedRef = useRef(null);

  const canvasRef = useRef(null);
  const lampRef = useRef(null);
  const glyphRef = useRef(null);
  const cardRef = useRef(null);
  const engineRef = useRef(null);
  const phaseRef = useRef(phase);
  const lessonRef = useRef(lesson);
  const lingerTimer = useRef(null);
  phaseRef.current = phase;
  lessonRef.current = lesson;

  // ---- creature engine ----------------------------------------------------
  useEffect(() => {
    const engine = createCreature({
      canvas: canvasRef.current,
      lampEl: lampRef.current,
      glyphEl: glyphRef.current,
      setPhase,
    });
    engineRef.current = engine;
    return () => engine.destroy();
  }, []);

  // ---- stage scale (SPEC-v0.2.1.md §6) ------------------------------------
  // The scene keeps its internal 960×640 coordinate system and scales as a
  // whole. Base sprite pixels are 2px, so every half-step scale (1, 1.5, 2…)
  // renders sprites at an exact integer pixel size (2x, 3x, 4x…) — and the
  // creature's waypoints stay valid at every size by construction.
  useEffect(() => {
    const compute = () => {
      const fits = (s) =>
        window.innerWidth >= STAGE_W * s + 30 &&
        window.innerHeight >= STAGE_H * s + 110;
      let s = 1;
      for (const c of [1.5, 2, 2.5, 3]) if (fits(c)) s = c;
      setScale(s);
      setIsFs(!!document.fullscreenElement);
    };
    compute();
    window.addEventListener("resize", compute);
    document.addEventListener("fullscreenchange", compute);
    return () => {
      window.removeEventListener("resize", compute);
      document.removeEventListener("fullscreenchange", compute);
    };
  }, []);

  // ---- audio unlock on first interaction ----------------------------------
  useEffect(() => {
    const unlock = () => ensureAudio();
    document.addEventListener("pointerdown", unlock, { once: true });
    document.addEventListener("keydown", unlock, { once: true });
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
    };
  }, []);

  // ---- lesson flow ---------------------------------------------------------
  function startLessonFlow(L) {
    ensureAudio().then(() => sfx.bell()); // bell rings on arrival
    setBellRung(true);
    setTimeout(() => setBellRung(false), 700);
    setLesson(L);
    setResult(null);
    setChosen(null);
    setPhase("summon");
    const anchor = BENCH_ANCHORS[Math.floor(Math.random() * BENCH_ANCHORS.length)];
    engineRef.current?.startLesson(anchor);
  }

  // manual trigger (L / bell) — the dev/demo trigger, serves static questions
  function triggerLesson() {
    if (phaseRef.current !== "idle") return;
    startLessonFlow(nextLesson());
  }

  // real lessons pushed from the server over SSE
  function deliverLesson(L) {
    if (phaseRef.current !== "idle") return; // ephemeral — an active lesson wins
    startLessonFlow(L);
  }

  // ---- server connection (SSE + key state) --------------------------------
  useEffect(() => {
    const es = new EventSource(`${SERVER}/events`);
    es.onmessage = (e) => {
      let msg;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      if (msg.type === "hello" || msg.type === "status") {
        setServer({
          connected: true,
          keyed: !!msg.keyed,
          keyRejected: !!msg.keyRejected,
          setupShown: !!msg.setupShown,
        });
        if (typeof msg.allTimeCostUsd === "number") {
          setAllTimeCostUsd(msg.allTimeCostUsd);
          if (msg.allTimeCostUsd > 0) setCostVisible(true);
        }
      } else if (msg.type === "lesson" && msg.lesson) {
        if (msg.usage) {
          setTabCostUsd((c) => c + msg.usage.costUsd);
          setAllTimeCostUsd((c) => c + msg.usage.costUsd);
          setCostVisible(true);
        }
        deliverLesson(msg.lesson);
      }
    };
    // EventSource auto-reconnects; each reconnect re-sends "hello" with fresh
    // key state, which is how a key added on server restart gets detected
    es.onerror = () => setServer((s) => ({ ...s, connected: false }));
    return () => es.close();
  }, []);

  function copyText(text, id) {
    try {
      navigator.clipboard?.writeText(text).catch(() => {});
    } catch {}
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1200);
  }

  function openSetupPanel() {
    setPanelOpen(true);
    engineRef.current?.pointAt(SETUP_POINT_X);
  }

  // the unlock sequence — fires on hot-switch when a valid key is detected
  function runUnlockSequence() {
    setPanelOpen(false);
    setUnlocking(true); // padlock swings open, then fades
    ensureAudio().then(() => {
      sfx.unlock();
      setTimeout(() => sfx.sting(), 350);
    });
    setTimeout(() => engineRef.current?.celebrate(2.5), 350);
    setTimeout(() => setUnlocking(false), 1700);
  }

  useEffect(() => {
    if (!server.connected) return;
    const prev = prevKeyedRef.current;
    prevKeyedRef.current = server.keyed;
    if (prev === false && server.keyed) runUnlockSequence();
  }, [server]);

  // nudge for the "pasted the key, forgot to hit save" case — the panel
  // otherwise gives no signal that nothing's been detected yet
  useEffect(() => {
    if (!panelOpen || server.keyed) {
      setWaitingLong(false);
      return;
    }
    const t = setTimeout(() => setWaitingLong(true), 20000);
    return () => clearTimeout(t);
  }, [panelOpen, server.keyed]);

  // first-run discoverability insurance: the panel opens itself exactly once,
  // ever — the flag lives server-side so no reload resurrects it
  useEffect(() => {
    if (!server.connected || server.keyed || server.setupShown || autoOpenedRef.current) return;
    autoOpenedRef.current = true;
    const t = setTimeout(() => {
      openSetupPanel();
      fetch(`${SERVER}/setup-seen`, { method: "POST" }).catch(() => {});
    }, 1200);
    return () => clearTimeout(t);
  }, [server]);

  function dismissLesson() {
    if (!["asking", "reacting", "linger"].includes(phaseRef.current)) return;
    clearTimeout(lingerTimer.current);
    setPhase("idle");
    setResult(null);
    setChosen(null);
    engineRef.current?.dismiss();
  }

  function answer(i) {
    if (phaseRef.current !== "asking") return;
    const kind = i === lessonRef.current.correctIndex ? "correct" : "wrong";
    // record the answer for real lessons — fire-and-forget, failures invisible
    if (Number.isInteger(lessonRef.current.id)) {
      fetch(`${SERVER}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: lessonRef.current.id, correct: kind === "correct" }),
      }).catch(() => {});
    }
    setChosen(i);
    setResult(kind);
    setPhase("reacting");
    engineRef.current?.react(kind);
    if (kind === "correct") sfx.flare();
    else sfx.dim();
    lingerTimer.current = setTimeout(() => {
      if (phaseRef.current === "reacting") {
        setPhase("linger");
        engineRef.current?.linger();
      }
    }, 2000);
  }

  // Dismiss gating (SPEC-v0.2.1.md §3): before the answer, keys — Esc
  // included — never touch the card; after the answer, any key dismisses.
  // L stays the lesson trigger and is exempt either way.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "l" || e.key === "L") {
        triggerLesson();
        return;
      }
      // in fullscreen, Esc belongs to the browser's fullscreen-exit —
      // it must not double as a post-answer dismiss (§4 addendum)
      if (e.key === "Escape" && document.fullscreenElement) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (["Shift", "Meta", "Alt", "Control", "CapsLock"].includes(e.key)) return;
      const ph = phaseRef.current;
      if (ph === "reacting" || ph === "linger") dismissLesson();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearTimeout(lingerTimer.current);
    };
  }, []);

  function toggleMute() {
    const m = !getMuted();
    setMuted(m);
    setMutedState(m);
  }

  function toggleMusic() {
    const MODES = ["workshop", "focus", "hyper"];
    const m = MODES[(MODES.indexOf(getMusicMode()) + 1) % MODES.length];
    setMusicMode(m);
    setMusicModeState(m);
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  }

  function onStagePointerDown(e) {
    if (!["asking", "reacting", "linger"].includes(phaseRef.current)) return;
    if (cardRef.current && cardRef.current.contains(e.target)) return;
    dismissLesson();
  }

  const lessonLive = phase !== "idle";
  const answered = phase === "reacting" || phase === "linger";
  const demoMode = server.connected && !server.keyed;

  return (
    <div
      className="app"
      style={{
        width: STAGE_W * scale + 2,
        margin: isFs && scale > 1 ? "8px auto" : undefined,
      }}
    >
      {/* ---- top bar ---- */}
      <header className="topbar">
        <span className="brand">Lotl</span>
        <span className="top-right">
          {costVisible && (
            <span style={{ position: "relative" }}>
              {costHover && (
                <span className="cost-tip">
                  ${tabCostUsd.toFixed(4)} this tab · ${allTimeCostUsd.toFixed(2)} all-time
                  <span className="cost-tip-disclaimer">
                    Cost of the Haiku calls Lotl makes to generate your lessons, billed to
                    your own key, not what Claude Code itself costs you.
                  </span>
                </span>
              )}
              <button
                className="usage-btn"
                onMouseEnter={() => setCostHover(true)}
                onMouseLeave={() => setCostHover(false)}
                onFocus={() => setCostHover(true)}
                onBlur={() => setCostHover(false)}
              >
                Usage
              </button>
            </span>
          )}
          <button
            className="mode-btn"
            onClick={toggleMusic}
            aria-label={"Music mode: " + musicMode}
            title="Toggle music mode"
          >
            {musicMode}
          </button>
          <button
            className="fs-btn"
            onClick={toggleFullscreen}
            aria-label={isFs ? "Exit fullscreen" : "Fullscreen"}
            title={isFs ? "Exit fullscreen" : "Fullscreen"}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
              {isFs ? (
                <path d="M5 1v4H1M9 1v4h4M5 13V9H1M9 13V9h4" />
              ) : (
                <path d="M1 5V1h4M13 5V1H9M1 9v4h4M13 9v4H9" />
              )}
            </svg>
          </button>
          <button
            className="mute-btn"
            onClick={toggleMute}
            aria-label={muted ? "Unmute" : "Mute"}
            title={muted ? "Unmute" : "Mute"}
          >
            <svg width="16" height="14" viewBox="0 0 16 14">
              <path d="M1 4.5H4L8 1v12L4 9.5H1z" fill="#8a8172" />
              {muted ? (
                <line x1="10" y1="3.5" x2="15" y2="10.5" stroke="#8a8172" strokeWidth="1.4" />
              ) : (
                <>
                  <path d="M10.5 4.5c1 .9 1 4.1 0 5" stroke="#8a8172" strokeWidth="1.2" fill="none" />
                  <path d="M12.6 3c1.9 1.6 1.9 6.4 0 8" stroke="#8a8172" strokeWidth="1.2" fill="none" opacity="0.55" />
                </>
              )}
            </svg>
          </button>
          <span className="watch">
            <span className="dot" />
            watching
          </span>
        </span>
      </header>

      {/* ---- stage ---- */}
      <div style={{ width: STAGE_W * scale, height: STAGE_H * scale, overflow: "hidden" }}>
      <div
        className="stage"
        style={{
          width: STAGE_W,
          height: STAGE_H,
          transform: `scale(${scale})`,
          transformOrigin: "0 0",
        }}
        onPointerDown={onStagePointerDown}
      >
        {/* ambient warm fill — the room is dimly lamp-lit, not a vacuum */}
        <div
          style={{
            position: "absolute", inset: 0, pointerEvents: "none",
            background:
              "radial-gradient(ellipse 90% 75% at 50% 46%, rgba(232,184,122,0.028), rgba(232,184,122,0) 70%)",
          }}
        />

        {/* background silhouettes — identifiable at a glance, still the
            dimmest layer (squint order: creature > lit surfaces > props >
            these) */}
        <div className="silhouettes">
          {/* shutter door, right */}
          <div style={{ position: "absolute", top: 70, right: "3%", width: 86, height: 230, border: "2px solid #2a251d", borderRadius: 2 }}>
            {[18, 38, 58, 78].map((y) => (
              <div key={y} style={{ position: "absolute", top: y, left: 0, right: 0, height: 1, background: "#282219" }} />
            ))}
          </div>
          {/* shelving, left */}
          <div style={{ position: "absolute", top: 96, left: "3%", width: 74, height: 150 }}>
            <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 2, background: "#2a251d" }} />
            <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 2, background: "#2a251d" }} />
            <div style={{ position: "absolute", top: 34, left: 0, right: 0, height: 3, background: "#2f2820" }} />
            <div style={{ position: "absolute", top: 84, left: 0, right: 0, height: 3, background: "#2f2820" }} />
            <div style={{ position: "absolute", top: 24, left: 8, width: 12, height: 10, background: "#262019" }} />
            <div style={{ position: "absolute", top: 22, left: 26, width: 8, height: 12, background: "#262019" }} />
            <div style={{ position: "absolute", top: 72, left: 12, width: 16, height: 12, background: "#262019", borderRadius: 1 }} />
          </div>
          {/* pegboard, upper middle */}
          <div style={{ position: "absolute", top: 56, left: "34%", width: 110, height: 56, border: "1px solid #2a251d", borderRadius: 2, background: "#12100d" }}>
            <div style={{ position: "absolute", top: 10, left: 12, width: 2, height: 22, background: "#2f2820" }} />
            <div style={{ position: "absolute", top: 14, left: 28, width: 18, height: 2, background: "#2f2820" }} />
            <div style={{ position: "absolute", top: 24, left: 28, width: 12, height: 2, background: "#2f2820" }} />
            <div style={{ position: "absolute", top: 10, left: 58, width: 10, height: 10, border: "2px solid #2f2820", borderRadius: "50%" }} />
            <div style={{ position: "absolute", top: 32, left: 60, width: 2, height: 14, background: "#2f2820", transform: "rotate(24deg)" }} />
            <div style={{ position: "absolute", top: 12, left: 82, width: 3, height: 26, background: "#2f2820" }} />
          </div>
        </div>

        {/* hanging sign */}
        <div className="sign-wrap">
          <div className="sign">
            <div className="hanger" style={{ left: "30%" }} />
            <div className="hanger" style={{ right: "30%" }} />
            <p className={"hook" + (lessonLive ? " on" : "")}>{lesson.hook}</p>
            <div className={"underglow" + (lessonLive ? " on" : "")} />
          </div>
          <p className={"meta" + (lessonLive ? " on" : "")}>{lesson.meta}</p>
        </div>

        {/* small hanging bulb */}
        <div style={{ position: "absolute", top: 0, left: "71%", width: 1, height: 118, background: "#201c16" }} />
        <div style={{ position: "absolute", top: 118, left: "71%", marginLeft: -6, width: 13, height: 16, background: "#282219", borderRadius: "0 0 3px 3px" }} />
        <div
          style={{
            position: "absolute", top: 134, left: "71%", marginLeft: -26,
            width: 0, height: 0,
            borderLeft: "26px solid transparent", borderRight: "26px solid transparent",
            borderBottom: "70px solid #e8b87a", opacity: 0.05, pointerEvents: "none",
          }}
        />

        {/* bell — top of ladder */}
        <button
          className={"bell" + (bellRung ? " rung" : "")}
          style={{ left: LADDER.left + 2, top: BENCH.top - 26 }}
          onClick={triggerLesson}
          aria-label="Ring the bell"
          title="Ring for a lesson"
        >
          <svg width="16" height="18" viewBox="0 0 16 18">
            <path
              d="M8 2C5 2 3.5 4.5 3.5 7.5V11L2 13h12l-1.5-2V7.5C12.5 4.5 11 2 8 2z"
              fill="#332c22"
              stroke="#4a3826"
              strokeWidth="1"
            />
            <circle cx="8" cy="15" r="1.5" fill="#4a3826" />
          </svg>
        </button>

        {/* lamp above bench */}
        <div style={{ position: "absolute", left: LAMP_CX - 17, top: BENCH.top - 30, width: 34, height: 10, background: "#282419", borderRadius: 2, zIndex: 1 }} />
        <div
          ref={lampRef}
          style={{
            position: "absolute", left: LAMP_CX - 125, top: BENCH.top - 20,
            width: 0, height: 0,
            borderLeft: "125px solid transparent", borderRight: "125px solid transparent",
            borderBottom: "215px solid #e8b87a", opacity: IDLE_LAMP,
            pointerEvents: "none", zIndex: 1,
          }}
        />

        {/* bench legs, down to the floor */}
        <div style={{ position: "absolute", left: BENCH.left + 6, top: BENCH.top + BENCH_HEIGHT, width: 8, height: FLOOR_Y - BENCH.top - BENCH_HEIGHT, background: "#241f17", zIndex: 1 }} />
        <div style={{ position: "absolute", left: BENCH_RIGHT - 14, top: BENCH.top + BENCH_HEIGHT, width: 8, height: FLOOR_Y - BENCH.top - BENCH_HEIGHT, background: "#241f17", zIndex: 1 }} />

        {/* ladder — the creature's route */}
        <div style={{ position: "absolute", left: LADDER.left, top: LADDER.top, width: LADDER.width, height: LADDER.bottom - LADDER.top, zIndex: 1 }}>
          <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 2, background: "#332c22" }} />
          <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 2, background: "#332c22" }} />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} style={{ position: "absolute", top: 22 + i * 50, left: 2, right: 2, height: 2, background: "#2f2820" }} />
          ))}
        </div>

        {/* workbench — the main stage */}
        <div
          ref={cardRef}
          className="bench"
          style={{ left: BENCH.left, top: BENCH.top, width: BENCH.width }}
        >
          {!["asking", "reacting", "linger"].includes(phase) ? (
            <div className="bench-slats">
              <div style={{ width: "50%" }} />
              <div style={{ width: "70%" }} />
              <div style={{ width: "34%" }} />
            </div>
          ) : (
            <div className="lesson fade-in">
              <p className="question">{lesson.question}</p>
              <div className="answers">
                {lesson.options.map((opt, i) => {
                  let cls = "answer";
                  if (answered) {
                    if (i === lesson.correctIndex) cls += " glow";
                    else if (i === chosen) cls += " dimmed";
                  }
                  return (
                    <button key={i} className={cls} disabled={answered} onClick={() => answer(i)}>
                      {opt}
                    </button>
                  );
                })}
              </div>
              {answered && result && (
                <p className="reveal fade-in">
                  {result === "correct" ? lesson.revealCorrect : lesson.revealWrong}
                </p>
              )}
              {answered && result && lesson.promptSuggestion && (
                <p className="prompt-line fade-in">
                  next time: "{lesson.promptSuggestion}"
                  <button
                    className="copy-btn"
                    onClick={() => copyText(lesson.promptSuggestion, "suggestion")}
                    aria-label="Copy prompt suggestion"
                    title="Copy"
                  >
                    <CopyIcon done={copiedId === "suggestion"} />
                  </button>
                </p>
              )}
              <button className="dismiss" onClick={dismissLesson} aria-label="Dismiss lesson">
                ▾
              </button>
            </div>
          )}
        </div>

        {/* tool chest — a perch, now right of center */}
        <div style={{ position: "absolute", left: CHEST.left, top: CHEST.top, width: CHEST.width, zIndex: 2 }}>
          <div style={{ position: "relative", width: "100%", background: "#181510", border: "1px solid #3a3227", borderRadius: 6 }}>
            <div style={{ padding: "9px 16px", borderBottom: "1px solid #2a251d", fontSize: 12, color: "#8a8172", whiteSpace: "nowrap" }}>
              Show me in my code <span style={{ color: "#4a4438", marginLeft: 8 }}>▸</span>
            </div>
            <div style={{ display: "flex" }}>
              <div style={{ flex: 7, height: 9, borderRight: "1px solid #2a251d" }} />
              <div style={{ flex: 7, height: 9, borderRight: "1px solid #2a251d" }} />
              <div style={{ flex: 6, height: 9 }} />
            </div>
          </div>
        </div>

        {/* floor */}
        <div style={{ position: "absolute", top: FLOOR_Y, left: 0, right: 0, height: 1, background: "#2f2b20" }} />
        <div style={{ position: "absolute", top: FLOOR_Y, left: "24%", width: 1, height: 6, background: "#242219" }} />
        <div style={{ position: "absolute", top: FLOOR_Y, left: "58%", width: 1, height: 6, background: "#242219" }} />
        <div style={{ position: "absolute", top: FLOOR_Y + 26, left: "47%", width: 40, height: 1, background: "#22201a" }} />
        {/* crate, bottom-left — his seat */}
        <div style={{ position: "absolute", left: CRATE.left, top: CRATE.top, width: CRATE.width, height: CRATE.height, background: "#28221a", border: "1px solid #3a3227", borderRadius: 2 }} />
        {/* floor toolbox — open, leather-dark, single amber latch */}
        <div style={{ position: "absolute", left: TOOLBOX.left, top: TOOLBOX.top, width: TOOLBOX.width, height: TOOLBOX.height, zIndex: 1 }}>
          <div style={{ position: "absolute", left: 0, bottom: 0, width: TOOLBOX.width, height: 11, background: "#3a2d1e", border: "1px solid #4a3826", borderRadius: 1 }} />
          <div style={{ position: "absolute", left: -4, top: -1, width: 12, height: 6, background: "#332718", border: "1px solid #4a3826", transform: "rotate(-24deg)" }} />
          <div style={{ position: "absolute", left: 11, top: 7, width: 2, height: 2, background: "#e8b87a" }} />
        </div>

        {/* the padlock — clasped on the bench front, only while locked */}
        {(demoMode || unlocking) && (
          <div style={{ position: "absolute", left: PADLOCK.left, top: PADLOCK.top, zIndex: 3 }}>
            {padlockHover && !unlocking && (
              <div className="padlock-tip">real lessons are locked — click to open the workshop up</div>
            )}
            <button
              className={"padlock" + (unlocking ? " unlocking" : "")}
              onClick={openSetupPanel}
              onMouseEnter={() => setPadlockHover(true)}
              onMouseLeave={() => setPadlockHover(false)}
              aria-label="Unlock real lessons"
            >
              <PadlockIcon open={unlocking} />
            </button>
          </div>
        )}

        {/* the setup panel — two copy-able paths, terminal-native */}
        {panelOpen && demoMode && (
          <div
            className="setup-panel fade-in"
            style={{ left: SETUP_PANEL.left, top: SETUP_PANEL.top, width: SETUP_PANEL.width }}
          >
            <button className="setup-x" onClick={() => setPanelOpen(false)} aria-label="Close setup panel">
              ×
            </button>
            <p className="setup-title">
              {server.keyRejected ? "that key didn't work" : "demo mode"}
            </p>
            {server.keyRejected ? (
              <p className="setup-text">
                check the key in <span className="setup-mono">~/.lotl/.env</span> and save again —
                lotl keeps watching.
              </p>
            ) : (
              <p className="setup-text">
                real lessons need your Anthropic API key. costs pennies per lesson, billed to
                your own key.{" "}
                <a
                  className="setup-link"
                  href="https://console.anthropic.com/settings/keys"
                  target="_blank"
                  rel="noreferrer"
                >
                  get a key ↗
                </a>
              </p>
            )}

            <p className="setup-path-label">do it yourself</p>
            <ol className="setup-steps">
              <li>
                open{" "}
                <button className="setup-inline-copy" onClick={() => copyText("~/.lotl/.env", "path")}>
                  ~/.lotl/.env <CopyIcon done={copiedId === "path"} />
                </button>{" "}
                in any editor
              </li>
              <li>
                add this line, then save:
                <button
                  className="setup-code"
                  onClick={() => copyText("ANTHROPIC_API_KEY=your-key-here", "line")}
                >
                  ANTHROPIC_API_KEY=your-key-here <CopyIcon done={copiedId === "line"} />
                </button>
              </li>
              <li>lotl notices within a few seconds — no restart.</li>
            </ol>
            {waitingLong && !server.keyRejected && (
              <p className="setup-muted">
                still nothing yet — make sure the file actually got saved, not just typed.
              </p>
            )}

            <p className="setup-path-label">or have your AI do the plumbing</p>
            <button className="setup-code" onClick={() => copyText(AI_PROMPT, "prompt")}>
              copy a prompt for Claude Code <CopyIcon done={copiedId === "prompt"} />
            </button>
            <p className="setup-muted">
              paste your key into the file, not into the chat — chats are saved to disk.
            </p>

            <p className="setup-trust">
              your key stays in that file on this machine and is used only to generate your
              lessons.
            </p>
          </div>
        )}

        {/* nap "z" glyph — driven by the engine */}
        <svg
          ref={glyphRef}
          width="6"
          height="6"
          viewBox="0 0 3 3"
          style={{
            position: "absolute", left: 0, top: 0, opacity: 0,
            zIndex: 6, pointerEvents: "none", willChange: "transform, opacity",
            shapeRendering: "crispEdges",
          }}
        >
          <rect x="0" y="0" width="3" height="1" fill="#ead7b5" />
          <rect x="1" y="1" width="1" height="1" fill="#ead7b5" />
          <rect x="0" y="2" width="3" height="1" fill="#ead7b5" />
        </svg>

        {/* the creature */}
        <canvas
          ref={canvasRef}
          className="creature"
          width={SPR_W}
          height={SPR_H}
        />
      </div>
      </div>

      {/* ---- footer ---- */}
      <footer className="footer">
        <span className="l">
          1 concept today
          {demoMode && (
            <button className="demo-pill" onClick={openSetupPanel}>
              demo mode
            </button>
          )}
        </span>
        <span className="r">What else happened ▸</span>
      </footer>
    </div>
  );
}
