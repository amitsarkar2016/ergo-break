import { useEffect, useState } from "react";
import { DashboardView } from "./components/DashboardView";
import { PopupView } from "./components/PopupView";
import { getState, subscribeState } from "./lib/bridge";
import type { EngineSnapshot } from "./types";
import "./App.css";

function App() {
  const isPopup =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("mode") === "popup";

  const [snapshot, setSnapshot] = useState<EngineSnapshot | null>(null);

  useEffect(() => {
    document.documentElement.dataset.mode = isPopup ? "popup" : "dashboard";
  }, [isPopup]);

  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;

    void getState().then((initial) => {
      if (active) setSnapshot(initial);
    });

    void subscribeState((next) => {
      if (active) setSnapshot(next);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      active = false;
      if (unlisten) unlisten();
    };
  }, []);

  if (isPopup) {
    return <PopupView snapshot={snapshot} />;
  }

  if (!snapshot) {
    return (
      <div className="loading-screen">
        <span>Loading ErgoBreak…</span>
      </div>
    );
  }

  return <DashboardView snapshot={snapshot} onSnapshot={setSnapshot} />;
}

export default App;
