import React from "react";
import { createRoot } from "react-dom/client";
import Garage from "./Garage.jsx";
import Intro from "./Intro.jsx";
import "./styles.css";

const SERVER = "http://127.0.0.1:4321";

// The intro is a separate route (SPEC-launch-intro.md), not a splash state
// inside Garage — but it must still only ever play once per running server
// process, even if this route gets refreshed or revisited. The server holds
// that flag (/intro-status), not sessionStorage, since "once" here means
// once per `lotl` launch, not once per browser tab.
function Root() {
  const isIntroPath = window.location.pathname === "/intro";
  const [showIntro, setShowIntro] = React.useState(isIntroPath ? null : false);

  React.useEffect(() => {
    if (!isIntroPath) return;
    fetch(`${SERVER}/intro-status`)
      .then((r) => r.json())
      .then((d) => setShowIntro(!!d.eligible))
      .catch(() => setShowIntro(false));
  }, [isIntroPath]);

  if (showIntro === null) return null; // brief gate while the server is asked
  if (showIntro) {
    return (
      <Intro
        onDone={() => {
          window.history.replaceState(null, "", "/");
          setShowIntro(false);
        }}
      />
    );
  }
  return <Garage />;
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
