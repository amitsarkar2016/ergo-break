import { useEffect, useState } from "react";
import {
  completeBreak,
  getAutostartEnabled,
  logWater,
  setAutostartEnabled,
  skipBreak,
  snoozeBreak,
  startDnd,
  stopDnd,
  togglePause,
  triggerTestBreak,
  updateConfig,
} from "../lib/bridge";
import {
  formatMmSs,
  type AppConfig,
  type EngineSnapshot,
  type PopupStyle,
  type ReminderConfig,
  type ReminderKind,
} from "../types";

interface DashboardViewProps {
  snapshot: EngineSnapshot;
  onSnapshot: (next: EngineSnapshot) => void;
}

const REMINDERS: Array<{
  kind: ReminderKind;
  label: string;
  detail: string;
}> = [
  { kind: "blink", label: "Blink & Eyes", detail: "20-20-20 dry-eye relief" },
  { kind: "posture", label: "Stand & Back", detail: "Posture & stretch break" },
  { kind: "water", label: "Drink Water", detail: "Hydration reminder" },
];

export function DashboardView({ snapshot, onSnapshot }: DashboardViewProps) {
  const [draft, setDraft] = useState<AppConfig>(snapshot.config);
  const [customDndMins, setCustomDndMins] = useState<number>(
    snapshot.config.dnd.defaultDurationMinutes,
  );
  const [dndReason, setDndReason] = useState<string>("");
  const [dndNotice, setDndNotice] = useState<string>("");
  const [autostartOn, setAutostartOn] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string>("");
  const [idleResetNotice, setIdleResetNotice] = useState<boolean>(false);

  useEffect(() => {
    setDraft(snapshot.config);
  }, [snapshot.config]);

  useEffect(() => {
    if (!snapshot.idle.justReturnedWithReset) return;
    setIdleResetNotice(true);
    const timer = setTimeout(() => setIdleResetNotice(false), 6000);
    return () => clearTimeout(timer);
  }, [snapshot.idle.justReturnedWithReset]);

  useEffect(() => {
    void getAutostartEnabled().then(setAutostartOn);
  }, []);

  const flashSaved = (text = "Saved") => {
    setStatusNote(text);
    setTimeout(() => setStatusNote(""), 1600);
  };

  const applyConfig = async (next: AppConfig) => {
    setDraft(next);
    const updated = await updateConfig(next);
    onSnapshot(updated);
    flashSaved();
  };

  const updateReminderField = <K extends keyof ReminderConfig>(
    kind: ReminderKind,
    field: K,
    value: ReminderConfig[K],
  ) => {
    const next: AppConfig = {
      ...draft,
      [kind]: {
        ...draft[kind],
        [field]: value,
      },
    };
    void applyConfig(next);
  };

  const handleToggleAutostart = async (checked: boolean) => {
    const actual = await setAutostartEnabled(checked);
    setAutostartOn(actual);
    flashSaved(actual ? "Startup enabled" : "Startup disabled");
  };

  const handleStartDnd = async (minutes: number) => {
    const [dndState, updated] = await startDnd(
      minutes,
      dndReason.trim() || undefined,
    );
    onSnapshot(updated);

    if (dndState.budgetExhausted) {
      setDndNotice(
        `Daily DND limit (${draft.dnd.dailyDndBudgetMinutes}m) has been used for today.`,
      );
    } else if (dndState.wasClamped) {
      setDndNotice(
        `Requested ${dndState.requestedMinutes}m; capped at ${dndState.appliedMinutes}m.`,
      );
    } else {
      setDndNotice("");
    }
  };

  const handleStopDnd = async () => {
    const updated = await stopDnd();
    onSnapshot(updated);
    setDndNotice("");
  };

  const dndUsedMins = Math.floor(snapshot.stats.dndSecondsUsedToday / 60);
  const maxDndCap = draft.dnd.maxDurationMinutes;
  const budgetMins = draft.dnd.dailyDndBudgetMinutes;

  const countdownFor = (kind: ReminderKind) =>
    kind === "blink"
      ? snapshot.countdowns.blinkSeconds
      : kind === "posture"
        ? snapshot.countdowns.postureSeconds
        : snapshot.countdowns.waterSeconds;

  const summaryFor = (kind: ReminderKind) =>
    kind === "blink"
      ? `${snapshot.stats.blinksCompleted} completed today`
      : kind === "posture"
        ? `${snapshot.stats.postureCompleted} completed today`
        : `${snapshot.stats.waterGlasses} of ${draft.waterGoalGlasses} glasses`;

  const statusText = snapshot.config.paused
    ? "Timers paused"
    : snapshot.idle.isIdle
      ? "Idle — timers paused"
      : snapshot.dnd.active
        ? `DND active (${formatMmSs(snapshot.dnd.remainingSeconds)} left)`
        : "Running in background";

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-title">
          <h1>ErgoBreak</h1>
          <span className="status-text">{statusText}</span>
        </div>
        <div className="top-bar-actions">
          {statusNote && <span className="saved-label">{statusNote}</span>}
          <button
            className="btn btn-secondary"
            onClick={async () => onSnapshot(await togglePause())}
          >
            {snapshot.config.paused ? "Resume Timers" : "Pause Timers"}
          </button>
        </div>
      </header>

      {/* Active Break Banner (visible if popup is open / waiting for confirmation) */}
      {idleResetNotice && (
        <div className="notice-bar">
          Welcome back — eye &amp; posture timers reset after your break away.
        </div>
      )}

      {snapshot.activeBreak && (
        <section className="panel active-break-bar">
          <div>
            <strong>{snapshot.activeBreak.title}</strong>
            <p className="muted-caption">
              {snapshot.activeBreak.awaitingAck
                ? "Waiting for your confirmation before restarting the timer."
                : `Break in progress — ${formatMmSs(snapshot.activeBreak.remainingSeconds)} left`}
            </p>
          </div>
          <div className="dnd-quick-group">
            <button
              className="btn btn-primary btn-sm"
              onClick={async () => onSnapshot(await completeBreak())}
            >
              Done
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={async () => onSnapshot(await snoozeBreak())}
            >
              Snooze {draft.snoozeMinutes}m
            </button>
            <button
              className="btn btn-text btn-sm"
              onClick={async () => onSnapshot(await skipBreak())}
            >
              Skip
            </button>
          </div>
        </section>
      )}

      {/* Active Timers */}
      <section className="timers-grid" aria-label="Active timers">
        {REMINDERS.map(({ kind, label, detail }) => {
          const cfg = draft[kind];
          const remaining = countdownFor(kind);
          const total = cfg.intervalMinutes * 60;
          const pct =
            total > 0 ? Math.min(100, ((total - remaining) / total) * 100) : 0;

          return (
            <div
              key={kind}
              className={`panel timer-card ${!cfg.enabled ? "is-disabled" : ""}`}
            >
              <div className="timer-card-top">
                <div>
                  <h2>{label}</h2>
                  <p className="muted-caption">{detail}</p>
                </div>
                <label className="toggle" title={`Toggle ${label}`}>
                  <input
                    type="checkbox"
                    checked={cfg.enabled}
                    onChange={(e) =>
                      updateReminderField(kind, "enabled", e.target.checked)
                    }
                  />
                  <span className="toggle-track" />
                </label>
              </div>

              <div className="timer-readout">
                <span className="timer-clock">
                  {cfg.enabled ? formatMmSs(remaining) : "Off"}
                </span>
                <span className="timer-meta">
                  Every {cfg.intervalMinutes}m / {cfg.breakSeconds}s
                </span>
              </div>

              <div className="meter-track">
                <div
                  className="meter-fill"
                  style={{ width: `${cfg.enabled ? pct : 0}%` }}
                />
              </div>

              <div className="timer-card-foot">
                <span className="muted-caption">{summaryFor(kind)}</span>
                {kind === "water" && (
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={async () => onSnapshot(await logWater())}
                  >
                    +1 Glass
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Time-Capped DND */}
      <section className={`panel dnd-card ${snapshot.dnd.active ? "dnd-on" : ""}`}>
        <div className="dnd-top">
          <div>
            <h2>
              {snapshot.dnd.active
                ? `Do Not Disturb — ${formatMmSs(snapshot.dnd.remainingSeconds)} left`
                : "Do Not Disturb"}
            </h2>
            <p className="muted-caption">
              Maximum session limit: {maxDndCap}m
              {budgetMins > 0
                ? ` • Used today: ${dndUsedMins} / ${budgetMins}m`
                : ` • Used today: ${dndUsedMins}m`}
              {snapshot.dnd.active && snapshot.dnd.reason
                ? ` • ${snapshot.dnd.reason}`
                : ""}
            </p>
          </div>

          {snapshot.dnd.active ? (
            <button className="btn btn-primary" onClick={handleStopDnd}>
              End DND
            </button>
          ) : (
            <div className="dnd-quick-group">
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => void handleStartDnd(15)}
              >
                15m
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => void handleStartDnd(30)}
              >
                30m
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => void handleStartDnd(maxDndCap)}
              >
                {maxDndCap}m (Max)
              </button>
            </div>
          )}
        </div>

        {!snapshot.dnd.active && (
          <div className="dnd-controls">
            <input
              type="text"
              className="input-text"
              placeholder="Optional note (e.g. Call, Focus)"
              value={dndReason}
              onChange={(e) => setDndReason(e.target.value)}
            />
            <div className="dnd-custom">
              <input
                type="number"
                min={1}
                max={240}
                className="input-num"
                value={customDndMins}
                onChange={(e) =>
                  setCustomDndMins(Math.max(1, Number(e.target.value) || 1))
                }
              />
              <span className="muted-caption">min</span>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => void handleStartDnd(customDndMins)}
              >
                Start DND
              </button>
            </div>
          </div>
        )}

        {(dndNotice || snapshot.dndJustExpired) && (
          <div className="notice-bar">
            {dndNotice ||
              "DND ended automatically — reminders have resumed."}
          </div>
        )}
      </section>

      {/* Settings */}
      <section className="settings-layout">
        <div className="panel settings-card">
          <div className="section-title">Reminder Settings</div>
          <div className="reminder-rows">
            {REMINDERS.map(({ kind, label }) => {
              const cfg = draft[kind];
              return (
                <div key={kind} className="reminder-row">
                  <div className="row-head">
                    <strong>{label}</strong>
                    <button
                      className="link-btn"
                      onClick={async () => onSnapshot(await triggerTestBreak(kind))}
                    >
                      Preview
                    </button>
                  </div>

                  <div className="row-fields">
                    <label className="field">
                      <span>Interval (m)</span>
                      <input
                        type="number"
                        min={1}
                        max={240}
                        className="input-num"
                        value={cfg.intervalMinutes}
                        onChange={(e) =>
                          updateReminderField(
                            kind,
                            "intervalMinutes",
                            Math.max(1, Math.min(240, Number(e.target.value) || 1)),
                          )
                        }
                      />
                    </label>

                    <label className="field">
                      <span>Break (s)</span>
                      <input
                        type="number"
                        min={5}
                        max={900}
                        className="input-num"
                        value={cfg.breakSeconds}
                        onChange={(e) =>
                          updateReminderField(
                            kind,
                            "breakSeconds",
                            Math.max(5, Math.min(900, Number(e.target.value) || 5)),
                          )
                        }
                      />
                    </label>

                    <label className="field">
                      <span>Popup</span>
                      <select
                        className="input-select"
                        value={cfg.popupStyle}
                        onChange={(e) =>
                          updateReminderField(
                            kind,
                            "popupStyle",
                            e.target.value as PopupStyle,
                          )
                        }
                      >
                        <option value="overlay">Center Overlay</option>
                        <option value="corner">Corner Card</option>
                      </select>
                    </label>

                    <label className="field-check">
                      <input
                        type="checkbox"
                        checked={cfg.soundEnabled}
                        onChange={(e) =>
                          updateReminderField(
                            kind,
                            "soundEnabled",
                            e.target.checked,
                          )
                        }
                      />
                      <span>Chime</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel settings-card">
          <div className="section-title">Startup &amp; DND Limits</div>
          <div className="system-fields">
            <label className="kv-row">
              <span>Launch on Windows startup</span>
              <input
                type="checkbox"
                checked={autostartOn}
                onChange={(e) => void handleToggleAutostart(e.target.checked)}
              />
            </label>

            <label className="kv-row">
              <span>Start minimized to system tray</span>
              <input
                type="checkbox"
                checked={draft.startMinimized}
                onChange={(e) =>
                  void applyConfig({
                    ...draft,
                    startMinimized: e.target.checked,
                  })
                }
              />
            </label>

            <label className="kv-row">
              <span>Pause timers when idle</span>
              <input
                type="checkbox"
                checked={draft.idle.enabled}
                onChange={(e) =>
                  void applyConfig({
                    ...draft,
                    idle: {
                      ...draft.idle,
                      enabled: e.target.checked,
                    },
                  })
                }
              />
            </label>

            {draft.idle.enabled && (
              <>
                <label className="kv-row">
                  <span>Pause after idle (minutes)</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    className="input-num"
                    value={draft.idle.pauseAfterMinutes}
                    onChange={(e) => {
                      const pauseMin = Math.max(
                        1,
                        Math.min(30, Number(e.target.value) || 3),
                      );
                      void applyConfig({
                        ...draft,
                        idle: {
                          ...draft.idle,
                          pauseAfterMinutes: pauseMin,
                          resetAfterMinutes: Math.max(
                            pauseMin,
                            draft.idle.resetAfterMinutes,
                          ),
                        },
                      });
                    }}
                  />
                </label>

                <label className="kv-row">
                  <span>Reset eye &amp; back timers after (minutes)</span>
                  <input
                    type="number"
                    min={draft.idle.pauseAfterMinutes}
                    max={60}
                    className="input-num"
                    value={draft.idle.resetAfterMinutes}
                    onChange={(e) => {
                      const resetMin = Math.max(
                        draft.idle.pauseAfterMinutes,
                        Math.min(60, Number(e.target.value) || 5),
                      );
                      void applyConfig({
                        ...draft,
                        idle: {
                          ...draft.idle,
                          resetAfterMinutes: resetMin,
                        },
                      });
                    }}
                  />
                </label>
              </>
            )}

            <label className="kv-row">
              <span>Keep popup open until confirmed</span>
              <input
                type="checkbox"
                checked={draft.requireAck}
                onChange={(e) =>
                  void applyConfig({
                    ...draft,
                    requireAck: e.target.checked,
                  })
                }
              />
            </label>

            <label className="kv-row">
              <span>Max DND session (minutes)</span>
              <input
                type="number"
                min={5}
                max={180}
                className="input-num"
                value={draft.dnd.maxDurationMinutes}
                onChange={(e) => {
                  const maxVal = Math.max(
                    5,
                    Math.min(180, Number(e.target.value) || 5),
                  );
                  void applyConfig({
                    ...draft,
                    dnd: {
                      ...draft.dnd,
                      maxDurationMinutes: maxVal,
                      defaultDurationMinutes: Math.min(
                        draft.dnd.defaultDurationMinutes,
                        maxVal,
                      ),
                    },
                  });
                }}
              />
            </label>

            <label className="kv-row">
              <span>Daily DND budget (minutes, 0 = off)</span>
              <input
                type="number"
                min={0}
                max={480}
                className="input-num"
                value={draft.dnd.dailyDndBudgetMinutes}
                onChange={(e) =>
                  void applyConfig({
                    ...draft,
                    dnd: {
                      ...draft.dnd,
                      dailyDndBudgetMinutes: Math.max(
                        0,
                        Math.min(480, Number(e.target.value) || 0),
                      ),
                    },
                  })
                }
              />
            </label>

            <label className="kv-row">
              <span>Catch up overdue breaks after DND</span>
              <input
                type="checkbox"
                checked={draft.dnd.catchUpAfterDnd}
                onChange={(e) =>
                  void applyConfig({
                    ...draft,
                    dnd: {
                      ...draft.dnd,
                      catchUpAfterDnd: e.target.checked,
                    },
                  })
                }
              />
            </label>

            <label className="kv-row">
              <span>Snooze duration (minutes)</span>
              <input
                type="number"
                min={1}
                max={30}
                className="input-num"
                value={draft.snoozeMinutes}
                onChange={(e) =>
                  void applyConfig({
                    ...draft,
                    snoozeMinutes: Math.max(
                      1,
                      Math.min(30, Number(e.target.value) || 5),
                    ),
                  })
                }
              />
            </label>

            <label className="kv-row">
              <span>Daily water goal (glasses)</span>
              <input
                type="number"
                min={1}
                max={24}
                className="input-num"
                value={draft.waterGoalGlasses}
                onChange={(e) =>
                  void applyConfig({
                    ...draft,
                    waterGoalGlasses: Math.max(
                      1,
                      Math.min(24, Number(e.target.value) || 8),
                    ),
                  })
                }
              />
            </label>
          </div>
        </div>
      </section>
    </div>
  );
}
