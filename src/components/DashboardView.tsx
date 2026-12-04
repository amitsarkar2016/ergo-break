import { useCallback, useEffect, useRef, useState } from "react";
import {
  completeBreak,
  delayWarning,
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
import { playGentleChime } from "../lib/sound";
import {
  checkForAppUpdate,
  dismissPendingUpdate,
  FALLBACK_APP_VERSION,
  getAppVersion,
  installPendingUpdate,
  subscribeCheckForUpdates,
} from "../lib/updater";
import {
  formatMmSs,
  type AppConfig,
  type AvailableUpdateInfo,
  type EngineSnapshot,
  type PopupStyle,
  type ReminderConfig,
  type ReminderKind,
  type UpdateDownloadProgress,
  type UpdaterStatus,
} from "../types";
import { HistoryView } from "./HistoryView";

interface DashboardViewProps {
  snapshot: EngineSnapshot;
  onSnapshot: (next: EngineSnapshot) => void;
}

type DashboardTab = "dashboard" | "history";

const REMINDERS: Array<{
  kind: ReminderKind;
  label: string;
  detail: string;
}> = [
  { kind: "blink", label: "Blink & Eyes", detail: "20-20-20 dry-eye relief" },
  { kind: "posture", label: "Stand & Back", detail: "Posture & stretch break" },
  { kind: "water", label: "Drink Water", detail: "Hydration reminder" },
];

function formatTimeValue(hour: number, minute: number): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function DashboardView({ snapshot, onSnapshot }: DashboardViewProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>("dashboard");
  const [draft, setDraft] = useState<AppConfig>(snapshot.config);
  const [customDndMins, setCustomDndMins] = useState<number>(
    snapshot.config.dnd.defaultDurationMinutes,
  );
  const [dndReason, setDndReason] = useState<string>("");
  const [dndNotice, setDndNotice] = useState<string>("");
  const [autostartOn, setAutostartOn] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string>("");
  const [idleResetNotice, setIdleResetNotice] = useState<boolean>(false);
  const [appVersion, setAppVersion] = useState<string>(FALLBACK_APP_VERSION);
  const [updateStatus, setUpdateStatus] = useState<UpdaterStatus>("idle");
  const [availableUpdate, setAvailableUpdate] =
    useState<AvailableUpdateInfo | null>(null);
  const [downloadProgress, setDownloadProgress] =
    useState<UpdateDownloadProgress | null>(null);
  const [updateError, setUpdateError] = useState<string>("");
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);
  const updateBusyRef = useRef<boolean>(false);

  const runUpdateCheck = useCallback(async (silent: boolean) => {
    if (updateBusyRef.current) return;
    updateBusyRef.current = true;
    if (!silent) {
      setUpdateStatus("checking");
      setUpdateError("");
    }
    try {
      const result = await checkForAppUpdate({ silent });
      if (result.available && result.info) {
        setAvailableUpdate(result.info);
        setBannerDismissed(false);
        setUpdateStatus("available");
        setUpdateError("");
      } else if (result.error) {
        setUpdateError(result.error);
        setUpdateStatus("error");
      } else if (!silent) {
        setAvailableUpdate(null);
        setUpdateStatus("up-to-date");
        setUpdateError("");
      }
    } finally {
      updateBusyRef.current = false;
    }
  }, []);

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
    void getAppVersion().then(setAppVersion);
  }, []);

  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;

    const startupTimer = setTimeout(() => {
      if (active) void runUpdateCheck(true);
    }, 6000);

    void subscribeCheckForUpdates(() => {
      if (!active) return;
      setActiveTab("dashboard");
      setBannerDismissed(false);
      void runUpdateCheck(false);
    }).then((fn) => {
      if (active) {
        unlisten = fn;
      } else {
        fn();
      }
    });

    return () => {
      active = false;
      clearTimeout(startupTimer);
      if (unlisten) unlisten();
    };
  }, [runUpdateCheck]);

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

  const handleInstallUpdate = async () => {
    if (updateBusyRef.current || !availableUpdate) return;
    updateBusyRef.current = true;
    setUpdateError("");
    setDownloadProgress(null);
    try {
      await installPendingUpdate(
        (progress) => setDownloadProgress(progress),
        (phase) => setUpdateStatus(phase),
      );
    } catch (err) {
      setUpdateStatus("error");
      setUpdateError(
        err instanceof Error && err.message.trim()
          ? err.message
          : "Could not install update",
      );
    } finally {
      updateBusyRef.current = false;
    }
  };

  const handleDismissUpdate = () => {
    setBannerDismissed(true);
    void dismissPendingUpdate();
  };

  const updateWorkTime = (
    boundary: "start" | "end",
    rawTime: string,
  ) => {
    const [hStr, mStr] = rawTime.split(":");
    const hour = Math.max(0, Math.min(23, Number(hStr) || 0));
    const minute = Math.max(0, Math.min(59, Number(mStr) || 0));
    void applyConfig({
      ...draft,
      workHours: {
        ...draft.workHours,
        ...(boundary === "start"
          ? { startHour: hour, startMinute: minute }
          : { endHour: hour, endMinute: minute }),
      },
    });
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
    : snapshot.workHours?.outsideWorkHours
      ? "Outside work hours — timers paused"
      : snapshot.idle.isIdle
        ? "Idle — timers paused"
        : snapshot.dnd.active
          ? `DND active (${formatMmSs(snapshot.dnd.remainingSeconds)} left)`
          : "Running in background";

  const volumePercent = Math.round((draft.soundVolume ?? 0.7) * 100);
  const isUpdating =
    updateStatus === "downloading" || updateStatus === "installing";
  const isCheckingUpdates = updateStatus === "checking";

  const updateStatusLabel =
    updateStatus === "checking"
      ? "Checking..."
      : updateStatus === "up-to-date"
        ? "Up to date"
        : updateStatus === "available"
          ? `Update available: v${availableUpdate?.version ?? ""}`
          : updateStatus === "downloading"
            ? downloadProgress?.percent != null
              ? `Downloading... ${downloadProgress.percent}%`
              : "Downloading..."
            : updateStatus === "installing"
              ? "Installing & restarting..."
              : updateStatus === "error"
                ? updateError || "Could not check for updates"
                : "Checks automatically on startup";

  const updateStatusTone =
    updateStatus === "available" ||
    updateStatus === "up-to-date" ||
    isUpdating
      ? "is-accent"
      : updateStatus === "error"
        ? "is-warn"
        : "";

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-title">
          <h1>ErgoBreak</h1>
          <span className="status-text">{statusText}</span>
        </div>

        <div className="top-bar-actions">
          {statusNote && <span className="saved-label">{statusNote}</span>}
          <div className="tab-switcher" role="tablist" aria-label="Views">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "dashboard"}
              className={`tab-btn ${activeTab === "dashboard" ? "is-active" : ""}`}
              onClick={() => setActiveTab("dashboard")}
            >
              Dashboard
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "history"}
              className={`tab-btn ${activeTab === "history" ? "is-active" : ""}`}
              onClick={() => setActiveTab("history")}
            >
              History
            </button>
          </div>
          <button
            className="btn btn-secondary"
            onClick={async () => onSnapshot(await togglePause())}
          >
            {snapshot.config.paused ? "Resume Timers" : "Pause Timers"}
          </button>
        </div>
      </header>

      {availableUpdate && !bannerDismissed && (
        <section className="panel update-banner" aria-label="Software update">
          <div className="update-banner-copy">
            <div className="update-banner-head">
              <strong>Update available</strong>
              <span className="update-version-tag">
                v{availableUpdate.version}
              </span>
              <span className="muted-caption">
                (current v{availableUpdate.currentVersion})
              </span>
            </div>
            <p className="update-notes">
              {availableUpdate.body?.trim() ||
                "A new release of ErgoBreak is ready to install."}
            </p>
            {isUpdating && (
              <div className="update-progress-wrap">
                <div className="meter-track update-progress-track">
                  <div
                    className="meter-fill"
                    style={{
                      width: `${
                        updateStatus === "installing"
                          ? 100
                          : (downloadProgress?.percent ?? 15)
                      }%`,
                    }}
                  />
                </div>
                <span className="muted-caption">
                  {updateStatus === "installing"
                    ? "Installing & restarting…"
                    : downloadProgress?.percent != null
                      ? `Downloading… ${downloadProgress.percent}%`
                      : "Downloading…"}
                </span>
              </div>
            )}
            {updateStatus === "error" && updateError && (
              <p className="update-settings-status is-warn">{updateError}</p>
            )}
          </div>
          <div className="update-banner-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isUpdating}
              onClick={() => void handleInstallUpdate()}
            >
              {updateStatus === "installing"
                ? "Restarting…"
                : updateStatus === "downloading"
                  ? downloadProgress?.percent != null
                    ? `Downloading ${downloadProgress.percent}%`
                    : "Downloading…"
                  : "Install & Restart"}
            </button>
            {!isUpdating && (
              <button
                type="button"
                className="btn btn-text btn-sm"
                onClick={handleDismissUpdate}
              >
                Later
              </button>
            )}
          </div>
        </section>
      )}

      {idleResetNotice && (
        <div className="notice-bar">
          Welcome back — eye &amp; posture timers reset after your break away.
        </div>
      )}

      {snapshot.workHours?.isLateNight && (
        <div className="notice-bar">
          Late-night wind-down — it is past {formatTimeValue(draft.workHours.lateNightAlertHour, 0)}. Consider wrapping up for the evening.
        </div>
      )}

      {!snapshot.activeBreak && snapshot.pendingWarning && (
        <section className="panel active-break-bar">
          <div>
            <strong>
              {REMINDERS.find((r) => r.kind === snapshot.pendingWarning?.kind)
                ?.label ?? "Break"}{" "}
              starting in {snapshot.pendingWarning.secondsUntilBreak}s
            </strong>
            <p className="muted-caption">
              Pre-break heads-up — finish your thought or delay by 2 minutes.
            </p>
          </div>
          <button
            className="btn btn-secondary btn-sm"
            onClick={async () => onSnapshot(await delayWarning(2))}
          >
            Delay 2m
          </button>
        </section>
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

      {activeTab === "history" ? (
        <HistoryView
          stats={snapshot.stats}
          waterGoalGlasses={draft.waterGoalGlasses}
        />
      ) : (
        <>
          {/* Active Timers */}
          <section className="timers-grid" aria-label="Active timers">
            {REMINDERS.map(({ kind, label, detail }) => {
              const cfg = draft[kind];
              const remaining = countdownFor(kind);
              const total = cfg.intervalMinutes * 60;
              const pct =
                total > 0
                  ? Math.min(100, ((total - remaining) / total) * 100)
                  : 0;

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
          <section
            className={`panel dnd-card ${snapshot.dnd.active ? "dnd-on" : ""}`}
          >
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
            <div className="settings-column">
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
                            onClick={async () =>
                              onSnapshot(await triggerTestBreak(kind))
                            }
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
                                  Math.max(
                                    1,
                                    Math.min(240, Number(e.target.value) || 1),
                                  ),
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
                                  Math.max(
                                    5,
                                    Math.min(900, Number(e.target.value) || 5),
                                  ),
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
                <div className="section-title">Global Shortcuts</div>
                <div className="system-fields">
                  <div className="kv-row">
                    <span>Toggle Do Not Disturb ({draft.dnd.defaultDurationMinutes}m)</span>
                    <kbd className="kbd-key">Ctrl + Alt + D</kbd>
                  </div>
                  <div className="kv-row">
                    <span>Log +1 glass of water</span>
                    <kbd className="kbd-key">Ctrl + Alt + W</kbd>
                  </div>
                </div>
              </div>
            </div>

            <div className="panel settings-card">
              <div className="section-title">Startup, Schedule &amp; DND</div>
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
                  <span>Pre-break warning (seconds, 0 = off)</span>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    className="input-num"
                    value={draft.preBreakWarningSeconds}
                    onChange={(e) =>
                      void applyConfig({
                        ...draft,
                        preBreakWarningSeconds: Math.max(
                          0,
                          Math.min(60, Number(e.target.value) || 0),
                        ),
                      })
                    }
                  />
                </label>

                <div className="kv-row">
                  <span>Chime volume ({volumePercent}%)</span>
                  <div className="volume-control">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      className="input-range"
                      aria-label="Chime volume"
                      value={volumePercent}
                      onChange={(e) => {
                        const nextVol = Math.max(
                          0,
                          Math.min(1, Number(e.target.value) / 100),
                        );
                        void applyConfig({
                          ...draft,
                          soundVolume: nextVol,
                        });
                      }}
                    />
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => playGentleChime(draft.soundVolume)}
                    >
                      Test
                    </button>
                  </div>
                </div>

                <label className="kv-row">
                  <span>Auto-DND in fullscreen / presentations</span>
                  <input
                    type="checkbox"
                    checked={draft.dnd.autoDndFullscreen}
                    onChange={(e) =>
                      void applyConfig({
                        ...draft,
                        dnd: {
                          ...draft.dnd,
                          autoDndFullscreen: e.target.checked,
                        },
                      })
                    }
                  />
                </label>

                <label className="kv-row">
                  <span>Only run timers during work hours</span>
                  <input
                    type="checkbox"
                    checked={draft.workHours.enabled}
                    onChange={(e) =>
                      void applyConfig({
                        ...draft,
                        workHours: {
                          ...draft.workHours,
                          enabled: e.target.checked,
                        },
                      })
                    }
                  />
                </label>

                {draft.workHours.enabled && (
                  <div className="sub-group">
                    <label className="kv-row">
                      <span>Workday start</span>
                      <input
                        type="time"
                        className="input-time"
                        value={formatTimeValue(
                          draft.workHours.startHour,
                          draft.workHours.startMinute,
                        )}
                        onChange={(e) => updateWorkTime("start", e.target.value)}
                      />
                    </label>
                    <label className="kv-row">
                      <span>Workday end</span>
                      <input
                        type="time"
                        className="input-time"
                        value={formatTimeValue(
                          draft.workHours.endHour,
                          draft.workHours.endMinute,
                        )}
                        onChange={(e) => updateWorkTime("end", e.target.value)}
                      />
                    </label>
                    <label className="kv-row">
                      <span>Late-night alert hour (0–23)</span>
                      <input
                        type="number"
                        min={0}
                        max={23}
                        className="input-num"
                        value={draft.workHours.lateNightAlertHour}
                        onChange={(e) =>
                          void applyConfig({
                            ...draft,
                            workHours: {
                              ...draft.workHours,
                              lateNightAlertHour: Math.max(
                                0,
                                Math.min(23, Number(e.target.value) || 0),
                              ),
                            },
                          })
                        }
                      />
                    </label>
                  </div>
                )}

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
                  <div className="sub-group">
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
                  </div>
                )}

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

                <div className="update-settings-row">
                  <div className="update-settings-meta">
                    <span className="update-settings-title">
                      App Updates · v{appVersion}
                    </span>
                    <span className={`update-settings-status ${updateStatusTone}`}>
                      {updateStatusLabel}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={isCheckingUpdates || isUpdating}
                    onClick={() => {
                      setBannerDismissed(false);
                      void runUpdateCheck(false);
                    }}
                  >
                    {isCheckingUpdates ? "Checking…" : "Check for Updates"}
                  </button>
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
