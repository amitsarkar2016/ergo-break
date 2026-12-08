import { useCallback, useEffect, useRef, useState } from "react";
import { completeBreak, delayWarning, getAutostartEnabled, setAutostartEnabled, skipBreak, snoozeBreak, togglePause, updateConfig } from "../lib/bridge";
import { checkForAppUpdate, dismissPendingUpdate, FALLBACK_APP_VERSION, getAppVersion, installPendingUpdate, subscribeCheckForUpdates } from "../lib/updater";
import { formatMmSs, type AppConfig, type AvailableUpdateInfo, type BuiltinReminderKind, type EngineSnapshot, type UpdateDownloadProgress, type UpdaterStatus } from "../types";
import { HistoryView } from "./HistoryView";
import { BellIcon, CalendarIcon, CheckIcon, ClockIcon, DownloadIcon, MoonIcon, PauseIcon, PlayIcon, ReminderGlyph, ShieldIcon, SlidersIcon } from "./Icons";
import { RemindersTab } from "./RemindersTab";
import { SettingsTab } from "./SettingsTab";
import { TimersTab } from "./TimersTab";

interface DashboardViewProps {
  snapshot: EngineSnapshot;
  onSnapshot: (next: EngineSnapshot) => void;
}

type NavTab = "timers" | "reminders" | "history" | "settings";

const NAV_ITEMS: Array<{ id: NavTab; label: string; subtitle: string }> = [
  { id: "timers", label: "Timers", subtitle: "Live countdowns & Do Not Disturb" },
  { id: "reminders", label: "Reminders", subtitle: "Built-in & custom break cadence" },
  { id: "history", label: "History", subtitle: "7-day habit log & streaks" },
  { id: "settings", label: "Settings", subtitle: "Startup, DND limits, audio & updates" },
];

function getStatusInfo(snapshot: EngineSnapshot): { label: string; tone: string } {
  if (snapshot.config.paused) return { label: "Timers paused", tone: "is-muted" };
  if (snapshot.workHours?.outsideWorkHours) return { label: "Outside work hours", tone: "is-muted" };
  if (snapshot.idle.isIdle) return { label: "Idle — paused", tone: "is-muted" };
  if (snapshot.dnd.active) return { label: `DND · ${formatMmSs(snapshot.dnd.remainingSeconds)}`, tone: "is-warn" };
  return { label: "Active", tone: "is-accent" };
}

function getUpdateStatusLabel(status: UpdaterStatus, available: AvailableUpdateInfo | null, progress: UpdateDownloadProgress | null, error: string): string {
  switch (status) {
    case "checking": return "Checking...";
    case "up-to-date": return "Up to date";
    case "available": return `v${available?.version ?? ""} available`;
    case "downloading": return progress?.percent != null ? `Downloading ${progress.percent}%` : "Downloading...";
    case "installing": return "Installing & restarting...";
    case "error": return error || "Update check failed";
    default: return "Auto-checks on startup";
  }
}

export function DashboardView({ snapshot, onSnapshot }: DashboardViewProps) {
  const [activeTab, setActiveTab] = useState<NavTab>("timers");
  const [draft, setDraft] = useState<AppConfig>(snapshot.config);
  const [autostartOn, setAutostartOn] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string>("");
  const [idleResetNotice, setIdleResetNotice] = useState<boolean>(false);
  const [appVersion, setAppVersion] = useState<string>(FALLBACK_APP_VERSION);
  const [updateStatus, setUpdateStatus] = useState<UpdaterStatus>("idle");
  const [availableUpdate, setAvailableUpdate] = useState<AvailableUpdateInfo | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<UpdateDownloadProgress | null>(null);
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

  useEffect(() => setDraft(snapshot.config), [snapshot.config]);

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
    const startupTimer = setTimeout(() => { if (active) void runUpdateCheck(true); }, 6000);

    void subscribeCheckForUpdates(() => {
      if (!active) return;
      setActiveTab("timers");
      setBannerDismissed(false);
      void runUpdateCheck(false);
    }).then((fn) => {
      if (active) unlisten = fn;
      else fn();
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
    onSnapshot(await updateConfig(next));
    flashSaved();
  };

  const handleToggleBuiltin = (kind: BuiltinReminderKind, enabled: boolean) => {
    void applyConfig({ ...draft, [kind]: { ...draft[kind], enabled } });
  };

  const handleToggleCustom = (id: string, enabled: boolean) => {
    void applyConfig({
      ...draft,
      customReminders: draft.customReminders.map((r) => (r.id === id ? { ...r, enabled } : r)),
    });
  };

  const handleToggleAutostart = async (checked: boolean) => {
    const actual = await setAutostartEnabled(checked);
    setAutostartOn(actual);
    flashSaved(actual ? "Startup enabled" : "Startup disabled");
  };

  const handleInstallUpdate = async () => {
    if (updateBusyRef.current || !availableUpdate) return;
    updateBusyRef.current = true;
    setUpdateError("");
    setDownloadProgress(null);
    try {
      await installPendingUpdate(setDownloadProgress, setUpdateStatus);
    } catch (err) {
      setUpdateStatus("error");
      setUpdateError(err instanceof Error && err.message.trim() ? err.message : "Could not install update");
    } finally {
      updateBusyRef.current = false;
    }
  };

  const statusInfo = getStatusInfo(snapshot);
  const isUpdating = updateStatus === "downloading" || updateStatus === "installing";
  const isCheckingUpdates = updateStatus === "checking";
  const updateStatusLabel = getUpdateStatusLabel(updateStatus, availableUpdate, downloadProgress, updateError);
  const updateStatusTone =
    updateStatus === "available" || updateStatus === "up-to-date" || isUpdating
      ? "is-accent"
      : updateStatus === "error"
        ? "is-warn"
        : "";
  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  const pendingWarningIcon =
    snapshot.pendingWarning?.kind === "custom"
      ? (draft.customReminders.find((r) => r.id === snapshot.pendingWarning?.customId)?.icon ?? "bell")
      : snapshot.pendingWarning?.kind === "blink"
        ? "eye"
        : snapshot.pendingWarning?.kind === "posture"
          ? "posture"
          : "water";

  const activeBreakIcon =
    snapshot.activeBreak?.kind === "custom"
      ? snapshot.activeBreak.icon
      : snapshot.activeBreak?.kind === "blink"
        ? "eye"
        : snapshot.activeBreak?.kind;

  return (
    <div className="app-layout">
      <aside className="app-sidebar" aria-label="Primary navigation">
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden="true"><ShieldIcon size={18} /></div>
          <div className="brand-copy">
            <h1>ErgoBreak</h1>
            <div className="sidebar-status">
              <span className={`status-dot ${statusInfo.tone}`} />
              <span>{statusInfo.label}</span>
            </div>
          </div>
        </div>

        <nav className="sidebar-nav" role="tablist" aria-label="Sections">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeTab === item.id}
              className={`nav-item ${activeTab === item.id ? "is-active" : ""}`}
              onClick={() => setActiveTab(item.id)}
            >
              {item.id === "timers" && <ClockIcon size={18} />}
              {item.id === "reminders" && <BellIcon size={18} />}
              {item.id === "history" && <CalendarIcon size={18} />}
              {item.id === "settings" && <SlidersIcon size={18} />}
              <span>{item.label}</span>
              {item.id === "reminders" && draft.customReminders.length > 0 && (
                <span className="nav-count">{3 + draft.customReminders.length}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className={`btn sidebar-pause-btn ${snapshot.config.paused ? "btn-primary" : "btn-secondary"}`}
            onClick={async () => onSnapshot(await togglePause())}
          >
            {snapshot.config.paused ? <PlayIcon size={15} /> : <PauseIcon size={15} />}
            <span>{snapshot.config.paused ? "Resume Timers" : "Pause Timers"}</span>
          </button>
          <button
            type="button"
            className="sidebar-version-row"
            onClick={() => {
              setBannerDismissed(false);
              setActiveTab("settings");
            }}
          >
            <span>v{appVersion}</span>
            {availableUpdate ? (
              <span className="version-badge is-accent">
                <DownloadIcon size={12} />
                <span>v{availableUpdate.version}</span>
              </span>
            ) : (
              <span className="version-badge">Desktop</span>
            )}
          </button>
        </div>
      </aside>

      <main className="app-main">
        <header className="view-header">
          <div className="view-header-title">
            <h2>{activeNavMeta.label}</h2>
            <span className="muted-caption">{activeNavMeta.subtitle}</span>
          </div>
          {statusNote && (
            <span className="saved-pill">
              <CheckIcon size={13} />
              <span>{statusNote}</span>
            </span>
          )}
        </header>

        {availableUpdate && !bannerDismissed && (
          <section className="panel update-banner" aria-label="Software update">
            <div className="update-banner-copy">
              <div className="update-banner-head">
                <DownloadIcon size={15} className="accent-icon" />
                <strong>Update available</strong>
                <span className="update-version-tag">v{availableUpdate.version}</span>
                <span className="muted-caption">(current v{availableUpdate.currentVersion})</span>
              </div>
              <p className="update-notes">{availableUpdate.body?.trim() || "A new release of ErgoBreak is ready to install."}</p>
              {isUpdating && (
                <div className="update-progress-wrap">
                  <div className="meter-track update-progress-track">
                    <div className="meter-fill" style={{ width: `${updateStatus === "installing" ? 100 : (downloadProgress?.percent ?? 15)}%` }} />
                  </div>
                  <span className="muted-caption">{updateStatusLabel}</span>
                </div>
              )}
              {updateStatus === "error" && updateError && <p className="update-settings-status is-warn">{updateError}</p>}
            </div>
            <div className="update-banner-actions">
              <button type="button" className="btn btn-primary btn-sm" disabled={isUpdating} onClick={() => void handleInstallUpdate()}>
                {updateStatus === "installing" ? "Restarting…" : isUpdating ? updateStatusLabel : "Install & Restart"}
              </button>
              {!isUpdating && (
                <button type="button" className="btn btn-text btn-sm" onClick={() => { setBannerDismissed(true); void dismissPendingUpdate(); }}>
                  Later
                </button>
              )}
            </div>
          </section>
        )}

        {idleResetNotice && (
          <div className="notice-bar">Welcome back — eye &amp; posture timers reset after your break away.</div>
        )}

        {snapshot.workHours?.isLateNight && (
          <div className="notice-bar banner-with-icon">
            <MoonIcon size={15} />
            <span>Late-night wind-down — past {String(draft.workHours.lateNightAlertHour).padStart(2, "0")}:00. Consider wrapping up.</span>
          </div>
        )}

        {!snapshot.activeBreak && snapshot.pendingWarning && (
          <section className="panel active-break-bar">
            <div className="banner-with-icon">
              <span className="icon-badge is-accent"><ReminderGlyph icon={pendingWarningIcon} size={17} /></span>
              <div>
                <strong>{snapshot.pendingWarning.title || "Break"} starting in {snapshot.pendingWarning.secondsUntilBreak}s</strong>
                <p className="muted-caption">Pre-break heads-up — finish your line or delay by 2 minutes.</p>
              </div>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={async () => onSnapshot(await delayWarning(2))}>
              Delay 2m
            </button>
          </section>
        )}

        {snapshot.activeBreak && (
          <section className="panel active-break-bar">
            <div className="banner-with-icon">
              <span className="icon-badge is-accent"><ReminderGlyph icon={activeBreakIcon} size={17} /></span>
              <div>
                <strong>{snapshot.activeBreak.title}</strong>
                <p className="muted-caption">
                  {snapshot.activeBreak.awaitingAck
                    ? "Waiting for confirmation before restarting timer."
                    : `In progress · ${formatMmSs(snapshot.activeBreak.remainingSeconds)} left`}
                </p>
              </div>
            </div>
            <div className="dnd-quick-group">
              <button type="button" className="btn btn-primary btn-sm" onClick={async () => onSnapshot(await completeBreak())}>Done</button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={async () => onSnapshot(await snoozeBreak())}>Snooze {draft.snoozeMinutes}m</button>
              <button type="button" className="btn btn-text btn-sm" onClick={async () => onSnapshot(await skipBreak())}>Skip</button>
            </div>
          </section>
        )}

        {activeTab === "timers" && (
          <TimersTab
            snapshot={snapshot}
            draft={draft}
            onSnapshot={onSnapshot}
            onToggleBuiltin={handleToggleBuiltin}
            onToggleCustom={handleToggleCustom}
            onManageReminders={() => setActiveTab("reminders")}
          />
        )}
        {activeTab === "reminders" && (
          <RemindersTab draft={draft} onApplyConfig={applyConfig} onSnapshot={onSnapshot} />
        )}
        {activeTab === "history" && (
          <HistoryView stats={snapshot.stats} waterGoalGlasses={draft.waterGoalGlasses} />
        )}
        {activeTab === "settings" && (
          <SettingsTab
            draft={draft}
            autostartOn={autostartOn}
            appVersion={appVersion}
            updateStatus={updateStatus}
            updateStatusLabel={updateStatusLabel}
            updateStatusTone={updateStatusTone}
            isCheckingUpdates={isCheckingUpdates}
            isUpdating={isUpdating}
            onApplyConfig={applyConfig}
            onToggleAutostart={handleToggleAutostart}
            onCheckUpdates={() => { setBannerDismissed(false); void runUpdateCheck(false); }}
          />
        )}
      </main>
    </div>
  );
}
