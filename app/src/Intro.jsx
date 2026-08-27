// Launch intro — SPEC-launch-intro.md. Plays once per `lotl` process launch,
// gated server-side (see /intro-status in server/index.js), then hands off
// to the garage. Head and eyes are separate layered PNGs so bob and
// eye-look can animate on independent timers without redrawing the whole face.

import React from "react";

import headNeutral from "./IntroAnimation/head_bob_neutral.png";
import headUp from "./IntroAnimation/head_bob_up.png";
import eyesForward from "./IntroAnimation/eyes_forward.png";
import eyesLeft from "./IntroAnimation/eyes_left.png";
import eyesRight from "./IntroAnimation/eyes_right.png";

const HEAD_FRAMES = { neutral: headNeutral, up: headUp };
const EYE_FRAMES = { forward: eyesForward, left: eyesLeft, right: eyesRight };
const EYE_SEQUENCE = ["forward", "left", "forward", "right"];

const BOB_INTERVAL_MS = 600;
const EYE_INTERVAL_MS = 550;
export const INTRO_FILL_MS = 3000; // must match the .intro-bar-fill animation duration in styles.css

export default function Intro({ onDone }) {
  const [bob, setBob] = React.useState("neutral");
  const [eyeIndex, setEyeIndex] = React.useState(0);

  React.useEffect(() => {
    const bobTimer = setInterval(
      () => setBob((b) => (b === "neutral" ? "up" : "neutral")),
      BOB_INTERVAL_MS
    );
    const eyeTimer = setInterval(
      () => setEyeIndex((i) => (i + 1) % EYE_SEQUENCE.length),
      EYE_INTERVAL_MS
    );
    const doneTimer = setTimeout(onDone, INTRO_FILL_MS);
    return () => {
      clearInterval(bobTimer);
      clearInterval(eyeTimer);
      clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div className="intro">
      <h1 className="intro-title">Lotl</h1>
      <div className="intro-face">
        <img src={HEAD_FRAMES[bob]} alt="" className="intro-face-layer" draggable={false} />
        <img
          src={EYE_FRAMES[EYE_SEQUENCE[eyeIndex]]}
          alt=""
          className="intro-face-layer"
          draggable={false}
        />
      </div>
      <div className="intro-bar-track">
        <div className="intro-bar-fill" />
      </div>
    </div>
  );
}
