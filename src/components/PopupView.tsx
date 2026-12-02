import { useEffect, useRef } from "react";
import { completeBreak, skipBreak, snoozeBreak } from "../lib/bridge";
import { playGentleChime } from "../lib/sound";
import { formatMmSs, type EngineSnapshot } from "../types";

interface PopupViewProps {
  snapshot: EngineSnapshot | null;
}

const CATEGORY_LABEL: Record<"blink" | "posture" | "water", string> = {
  blink: "Eye Break",
  posture: "Posture Break",
  water: "Hydration",
};

export function PopupView({ snapshot }: PopupViewProps) {
  const active = snapshot?.activeBreak ?? null;
  const snoozeMinutes = snapshot?.config.snoozeMinutes ?? 5;
  const lastSoundKeyRef = useRef<string>("");

  useEffect(() => {
    if (!active) {
      lastSoundKeyRef.current = "";
      return;
    }
    const key = `${active.kind}-${active.totalSeconds}-${active.title}`;
    if (active.soundEnabled && lastSoundKeyRef.current !== key) {
      lastSoundKeyRef.current = key;
      playGentleChime();
    }
  }, [active]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (!active) return;
      if (e.key === "Enter") {
        e.preventDefault();
        void completeBreak();
      } else if (e.key === "Escape") {
        e.preventDefault();
        void snoozeBreak();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [active]);

  if (!active) {
    return null;
  }

  const progress = active.awaitingAck
    ? 1
    : active.totalSeconds > 0
      ? Math.max(0, Math.min(1, active.remainingSeconds / active.totalSeconds))
      : 0;
  const isCorner = active.popupStyle === "corner";
  const radius = isCorner ? 24 : 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div className={`popup-root ${isCorner ? "popup-corner" : "popup-overlay"}`}>
      <div className={`popup-card ${active.awaitingAck ? "is-awaiting" : ""}`}>
        <div className="popup-top">
          <span className="popup-kicker">
            {CATEGORY_LABEL[active.kind]}
            {active.awaitingAck ? " • Waiting for confirmation" : ""}
          </span>
          <button
            className="popup-close"
            aria-label="Skip reminder"
            title="Skip"
            onClick={() => void skipBreak()}
          >
            ×
          </button>
        </div>

        <div className="popup-body">
          <div className="popup-ring-wrap">
            <svg
              className="popup-ring"
              width={isCorner ? 60 : 84}
              height={isCorner ? 60 : 84}
              viewBox={isCorner ? "0 0 60 60" : "0 0 84 84"}
            >
              <circle
                className="popup-ring-track"
                cx={isCorner ? 30 : 42}
                cy={isCorner ? 30 : 42}
                r={radius}
              />
              <circle
                className="popup-ring-fill"
                cx={isCorner ? 30 : 42}
                cy={isCorner ? 30 : 42}
                r={radius}
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
              />
            </svg>
            <span className="popup-timer">
              {active.awaitingAck ? "Ready" : formatMmSs(active.remainingSeconds)}
            </span>
          </div>

          <div className="popup-copy">
            <h2>{active.title}</h2>
            <p>
              {active.awaitingAck
                ? "Click Done when you're ready so the next timer starts."
                : active.tip}
            </p>
          </div>
        </div>

        <div className="popup-actions">
          <button className="btn btn-primary" onClick={() => void completeBreak()}>
            {active.awaitingAck ? "Mark Done" : "Done"}
          </button>
          <button className="btn btn-secondary" onClick={() => void snoozeBreak()}>
            Snooze {snoozeMinutes}m
          </button>
          <button className="btn btn-text" onClick={() => void skipBreak()}>
            Skip
          </button>
        </div>
      </div>
    </div>
  );
}
