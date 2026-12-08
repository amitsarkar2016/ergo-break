import { useEffect, useRef, useState } from "react";
import {
  completeBreak,
  delayWarning,
  skipBreak,
  snoozeBreak,
} from "../lib/bridge";
import { getActiveStepIndex, selectExercise } from "../lib/exercises";
import { playGentleChime, playPreBreakTick } from "../lib/sound";
import { formatMmSs, type EngineSnapshot, type ReminderKind } from "../types";
import { ReminderGlyph } from "./Icons";

interface PopupViewProps {
  snapshot: EngineSnapshot | null;
}

const CATEGORY_LABEL: Record<ReminderKind, string> = {
  blink: "Eye Break",
  posture: "Posture Break",
  water: "Hydration",
  custom: "Custom Break",
};

function iconForKind(
  kind: ReminderKind,
  customIcon?: string | null,
): string {
  if (kind === "custom") return customIcon || "bell";
  if (kind === "blink") return "eye";
  if (kind === "posture") return "posture";
  return "water";
}

export function PopupView({ snapshot }: PopupViewProps) {
  const active = snapshot?.activeBreak ?? null;
  const pending = snapshot?.pendingWarning ?? null;
  const snoozeMinutes = snapshot?.config.snoozeMinutes ?? 5;
  const soundVolume = snapshot?.config.soundVolume ?? 0.7;
  const warningTotalSeconds = snapshot?.config.preBreakWarningSeconds ?? 10;

  const lastSoundKeyRef = useRef<string>("");
  const lastWarningKeyRef = useRef<string>("");
  const [manualStepIdx, setManualStepIdx] = useState<number | null>(null);

  const activeBreakKey = active
    ? `${active.kind}-${active.customId ?? "builtin"}-${active.totalSeconds}-${active.title}`
    : "";

  useEffect(() => {
    setManualStepIdx(null);
  }, [activeBreakKey]);

  useEffect(() => {
    if (!active) {
      lastSoundKeyRef.current = "";
      return;
    }
    if (active.soundEnabled && lastSoundKeyRef.current !== activeBreakKey) {
      lastSoundKeyRef.current = activeBreakKey;
      playGentleChime(soundVolume);
    }
  }, [active, activeBreakKey, soundVolume]);

  useEffect(() => {
    if (active || !pending) {
      lastWarningKeyRef.current = "";
      return;
    }
    const warnKey = `${pending.kind}-${pending.customId ?? "builtin"}-${warningTotalSeconds}`;
    const customSound =
      pending.kind === "custom"
        ? (snapshot?.config.customReminders.find(
            (r) => r.id === pending.customId,
          )?.soundEnabled ?? true)
        : (snapshot?.config[pending.kind].soundEnabled ?? true);

    if (customSound && lastWarningKeyRef.current !== warnKey) {
      lastWarningKeyRef.current = warnKey;
      playPreBreakTick(soundVolume);
    }
  }, [active, pending, snapshot, soundVolume, warningTotalSeconds]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (active) {
        if (e.key === "Enter") {
          e.preventDefault();
          void completeBreak();
        } else if (e.key === "Escape") {
          e.preventDefault();
          void snoozeBreak();
        }
        return;
      }
      if (pending && e.key === "Escape") {
        e.preventDefault();
        void delayWarning(2);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [active, pending]);

  if (!active && pending) {
    const total = Math.max(1, warningTotalSeconds, pending.secondsUntilBreak);
    const progress = Math.max(
      0,
      Math.min(1, pending.secondsUntilBreak / total),
    );
    const radius = 24;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference * (1 - progress);

    const matchedCustom =
      pending.kind === "custom" && pending.customId
        ? snapshot?.config.customReminders.find((r) => r.id === pending.customId)
        : undefined;
    const pendingIcon = iconForKind(pending.kind, matchedCustom?.icon);
    const pendingTitle = pending.title || CATEGORY_LABEL[pending.kind];

    return (
      <div className="popup-root popup-corner">
        <div className="popup-card">
          <div className="popup-top">
            <span className="popup-kicker-wrap">
              <ReminderGlyph icon={pendingIcon} size={14} />
              <span className="popup-kicker">Heads Up · {pendingTitle}</span>
            </span>
          </div>

          <div className="popup-body">
            <div className="popup-ring-wrap">
              <svg
                className="popup-ring"
                width={60}
                height={60}
                viewBox="0 0 60 60"
              >
                <circle className="popup-ring-track" cx={30} cy={30} r={radius} />
                <circle
                  className="popup-ring-fill"
                  cx={30}
                  cy={30}
                  r={radius}
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                />
              </svg>
              <span className="popup-timer">{pending.secondsUntilBreak}s</span>
            </div>

            <div className="popup-copy">
              <h2>
                {pendingTitle} in {pending.secondsUntilBreak}s
              </h2>
              <p>Finish your current line, or delay by 2 minutes.</p>
            </div>
          </div>

          <div className="popup-actions">
            <button
              className="btn btn-primary btn-sm"
              onClick={() => void delayWarning(2)}
            >
              Delay 2m
            </button>
          </div>
        </div>
      </div>
    );
  }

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

  const exerciseSeed =
    active.kind === "blink"
      ? (snapshot?.stats.blinksCompleted ?? 0)
      : active.kind === "posture"
        ? (snapshot?.stats.postureCompleted ?? 0)
        : 0;
  const exercise = selectExercise(active.kind, exerciseSeed);
  const autoStepIdx = exercise
    ? getActiveStepIndex(
        exercise.steps,
        active.remainingSeconds,
        active.totalSeconds,
      )
    : 0;
  const stepIdx =
    manualStepIdx !== null && exercise
      ? Math.min(exercise.steps.length - 1, manualStepIdx)
      : autoStepIdx;
  const currentStep = exercise ? exercise.steps[stepIdx] : null;
  const activeIcon = iconForKind(active.kind, active.icon);

  return (
    <div className={`popup-root ${isCorner ? "popup-corner" : "popup-overlay"}`}>
      <div className={`popup-card ${active.awaitingAck ? "is-awaiting" : ""}`}>
        <div className="popup-top">
          <span className="popup-kicker-wrap">
            <ReminderGlyph icon={activeIcon} size={15} />
            <span className="popup-kicker">
              {active.kind === "custom" ? active.title : CATEGORY_LABEL[active.kind]}
              {exercise && !active.awaitingAck ? ` · ${exercise.name}` : ""}
              {active.awaitingAck ? " · Waiting for confirmation" : ""}
            </span>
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
            {active.awaitingAck ? (
              <>
                <h2>{active.title}</h2>
                <p>Click Done when you're ready so the next timer starts.</p>
              </>
            ) : exercise && currentStep ? (
              <>
                <div className="exercise-step-meta">
                  <span>
                    Step {stepIdx + 1} of {exercise.steps.length}
                  </span>
                  <div className="step-segments" role="tablist" aria-label="Exercise steps">
                    {exercise.steps.map((step, idx) => (
                      <button
                        key={step.title}
                        type="button"
                        className={`step-segment ${
                          idx === stepIdx
                            ? "is-active"
                            : idx < stepIdx
                              ? "is-done"
                              : ""
                        }`}
                        title={step.title}
                        aria-label={`Step ${idx + 1}: ${step.title}`}
                        onClick={() => setManualStepIdx(idx)}
                      />
                    ))}
                  </div>
                </div>
                <h2>{currentStep.title}</h2>
                <p>{currentStep.instruction}</p>
              </>
            ) : (
              <>
                <h2>{active.title}</h2>
                <p>{active.tip || "Take a calm break and reset your focus."}</p>
              </>
            )}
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
