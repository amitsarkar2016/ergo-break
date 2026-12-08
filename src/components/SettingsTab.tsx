import { playGentleChime } from "../lib/sound";
import type { AppConfig, UpdaterStatus } from "../types";
import {
  DownloadIcon,
  KeyboardIcon,
  ShieldIcon,
  SlidersIcon,
  VolumeIcon,
} from "./Icons";

interface SettingsTabProps {
  draft: AppConfig;
  autostartOn: boolean;
  appVersion: string;
  updateStatus: UpdaterStatus;
  updateStatusLabel: string;
  updateStatusTone: string;
  isCheckingUpdates: boolean;
  isUpdating: boolean;
  onApplyConfig: (next: AppConfig) => Promise<void>;
  onToggleAutostart: (enabled: boolean) => Promise<void>;
  onCheckUpdates: () => void;
}

function formatTimeValue(hour: number, minute: number): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function clampInt(raw: string, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  return Math.max(min, Math.min(max, Number.isFinite(n) ? n : fallback));
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="kv-row">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

function NumberRow({
  label,
  value,
  min,
  max,
  fallback,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  fallback: number;
  onChange: (val: number) => void;
}) {
  return (
    <label className="kv-row">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        className="input-num"
        value={value}
        onChange={(e) => onChange(clampInt(e.target.value, min, max, fallback))}
      />
    </label>
  );
}

export function SettingsTab({
  draft,
  autostartOn,
  appVersion,
  updateStatusLabel,
  updateStatusTone,
  isCheckingUpdates,
  isUpdating,
  onApplyConfig,
  onToggleAutostart,
  onCheckUpdates,
}: SettingsTabProps) {
  const volumePercent = Math.round((draft.soundVolume ?? 0.7) * 100);

  const updateWorkTime = (boundary: "start" | "end", rawTime: string) => {
    const [hStr, mStr] = rawTime.split(":");
    const hour = clampInt(hStr, 0, 23, 0);
    const minute = clampInt(mStr, 0, 59, 0);
    void onApplyConfig({
      ...draft,
      workHours: {
        ...draft.workHours,
        ...(boundary === "start"
          ? { startHour: hour, startMinute: minute }
          : { endHour: hour, endMinute: minute }),
      },
    });
  };

  return (
    <section className="settings-bento" aria-label="Application settings">
      <article className="panel settings-card">
        <div className="section-title-icon">
          <SlidersIcon size={17} />
          <span>Startup &amp; Popups</span>
        </div>
        <div className="system-fields">
          <ToggleRow
            label="Launch on Windows startup"
            checked={autostartOn}
            onChange={(checked) => void onToggleAutostart(checked)}
          />
          <ToggleRow
            label="Start minimized to tray"
            checked={draft.startMinimized}
            onChange={(startMinimized) => void onApplyConfig({ ...draft, startMinimized })}
          />
          <ToggleRow
            label="Keep popup until confirmed"
            checked={draft.requireAck}
            onChange={(requireAck) => void onApplyConfig({ ...draft, requireAck })}
          />
          <NumberRow
            label="Pre-break warning (s, 0 = off)"
            value={draft.preBreakWarningSeconds}
            min={0}
            max={60}
            fallback={0}
            onChange={(preBreakWarningSeconds) =>
              void onApplyConfig({ ...draft, preBreakWarningSeconds })
            }
          />
          <NumberRow
            label="Snooze duration (m)"
            value={draft.snoozeMinutes}
            min={1}
            max={30}
            fallback={5}
            onChange={(snoozeMinutes) => void onApplyConfig({ ...draft, snoozeMinutes })}
          />
          <NumberRow
            label="Daily water goal (glasses)"
            value={draft.waterGoalGlasses}
            min={1}
            max={24}
            fallback={8}
            onChange={(waterGoalGlasses) =>
              void onApplyConfig({ ...draft, waterGoalGlasses })
            }
          />
        </div>
      </article>

      <article className="panel settings-card">
        <div className="section-title-icon">
          <ShieldIcon size={17} />
          <span>DND &amp; Idle</span>
        </div>
        <div className="system-fields">
          <ToggleRow
            label="Auto-DND in fullscreen"
            checked={draft.dnd.autoDndFullscreen}
            onChange={(autoDndFullscreen) =>
              void onApplyConfig({ ...draft, dnd: { ...draft.dnd, autoDndFullscreen } })
            }
          />
          <NumberRow
            label="Max DND session (m)"
            value={draft.dnd.maxDurationMinutes}
            min={5}
            max={180}
            fallback={5}
            onChange={(maxDurationMinutes) =>
              void onApplyConfig({
                ...draft,
                dnd: {
                  ...draft.dnd,
                  maxDurationMinutes,
                  defaultDurationMinutes: Math.min(
                    draft.dnd.defaultDurationMinutes,
                    maxDurationMinutes,
                  ),
                },
              })
            }
          />
          <NumberRow
            label="Daily DND budget (m, 0 = off)"
            value={draft.dnd.dailyDndBudgetMinutes}
            min={0}
            max={480}
            fallback={0}
            onChange={(dailyDndBudgetMinutes) =>
              void onApplyConfig({
                ...draft,
                dnd: { ...draft.dnd, dailyDndBudgetMinutes },
              })
            }
          />
          <ToggleRow
            label="Catch up overdue breaks"
            checked={draft.dnd.catchUpAfterDnd}
            onChange={(catchUpAfterDnd) =>
              void onApplyConfig({ ...draft, dnd: { ...draft.dnd, catchUpAfterDnd } })
            }
          />
          <ToggleRow
            label="Pause timers when idle"
            checked={draft.idle.enabled}
            onChange={(enabled) =>
              void onApplyConfig({ ...draft, idle: { ...draft.idle, enabled } })
            }
          />
          {draft.idle.enabled && (
            <div className="sub-group">
              <NumberRow
                label="Pause after (m)"
                value={draft.idle.pauseAfterMinutes}
                min={1}
                max={30}
                fallback={3}
                onChange={(pauseAfterMinutes) =>
                  void onApplyConfig({
                    ...draft,
                    idle: {
                      ...draft.idle,
                      pauseAfterMinutes,
                      resetAfterMinutes: Math.max(
                        pauseAfterMinutes,
                        draft.idle.resetAfterMinutes,
                      ),
                    },
                  })
                }
              />
              <NumberRow
                label="Reset eye/back after (m)"
                value={draft.idle.resetAfterMinutes}
                min={draft.idle.pauseAfterMinutes}
                max={60}
                fallback={5}
                onChange={(resetAfterMinutes) =>
                  void onApplyConfig({
                    ...draft,
                    idle: { ...draft.idle, resetAfterMinutes },
                  })
                }
              />
            </div>
          )}
        </div>
      </article>

      <article className="panel settings-card">
        <div className="section-title-icon">
          <VolumeIcon size={17} />
          <span>Schedule &amp; Audio</span>
        </div>
        <div className="system-fields">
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
                onChange={(e) =>
                  void onApplyConfig({
                    ...draft,
                    soundVolume: Math.max(0, Math.min(1, Number(e.target.value) / 100)),
                  })
                }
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
          <ToggleRow
            label="Active only during work hours"
            checked={draft.workHours.enabled}
            onChange={(enabled) =>
              void onApplyConfig({
                ...draft,
                workHours: { ...draft.workHours, enabled },
              })
            }
          />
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
              <NumberRow
                label="Late-night alert hour (0–23)"
                value={draft.workHours.lateNightAlertHour}
                min={0}
                max={23}
                fallback={22}
                onChange={(lateNightAlertHour) =>
                  void onApplyConfig({
                    ...draft,
                    workHours: { ...draft.workHours, lateNightAlertHour },
                  })
                }
              />
            </div>
          )}
        </div>
      </article>

      <article className="panel settings-card">
        <div className="section-title-icon">
          <KeyboardIcon size={17} />
          <span>Shortcuts &amp; Updates</span>
        </div>
        <div className="system-fields">
          <div className="kv-row">
            <span>Toggle DND ({draft.dnd.defaultDurationMinutes}m)</span>
            <kbd className="kbd-key">Ctrl + Alt + D</kbd>
          </div>
          <div className="kv-row">
            <span>Log +1 glass of water</span>
            <kbd className="kbd-key">Ctrl + Alt + W</kbd>
          </div>
          <div className="update-settings-row">
            <div className="update-settings-meta">
              <span className="update-settings-title">ErgoBreak v{appVersion}</span>
              <span className={`update-settings-status ${updateStatusTone}`}>
                {updateStatusLabel}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isCheckingUpdates || isUpdating}
              onClick={onCheckUpdates}
            >
              <DownloadIcon size={14} />
              <span>{isCheckingUpdates ? "Checking…" : "Check Updates"}</span>
            </button>
          </div>
        </div>
      </article>
    </section>
  );
}
