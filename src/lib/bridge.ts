import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  disable as disableAutostart,
  enable as enableAutostart,
  isEnabled as isAutostartEnabled,
} from "@tauri-apps/plugin-autostart";
import type {
  AppConfig,
  BuiltinReminderKind,
  CustomReminderConfig,
  DailyRecord,
  DndState,
  EngineSnapshot,
} from "../types";

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in (window as unknown as Record<string, unknown>)
  );
}

const DEFAULT_SNAPSHOT: EngineSnapshot = {
  config: {
    blink: {
      enabled: true,
      intervalMinutes: 20,
      breakSeconds: 20,
      popupStyle: "overlay",
      soundEnabled: true,
    },
    posture: {
      enabled: true,
      intervalMinutes: 45,
      breakSeconds: 120,
      popupStyle: "overlay",
      soundEnabled: true,
    },
    water: {
      enabled: true,
      intervalMinutes: 40,
      breakSeconds: 15,
      popupStyle: "corner",
      soundEnabled: true,
    },
    customReminders: [],
    dnd: {
      maxDurationMinutes: 60,
      defaultDurationMinutes: 25,
      dailyDndBudgetMinutes: 120,
      catchUpAfterDnd: true,
      autoDndFullscreen: true,
    },
    idle: {
      enabled: true,
      pauseAfterMinutes: 3,
      resetAfterMinutes: 5,
    },
    workHours: {
      enabled: false,
      startHour: 9,
      startMinute: 0,
      endHour: 20,
      endMinute: 0,
      lateNightAlertHour: 22,
    },
    snoozeMinutes: 5,
    waterGoalGlasses: 8,
    paused: false,
    startMinimized: true,
    requireAck: true,
    preBreakWarningSeconds: 10,
    soundVolume: 0.7,
  },
  countdowns: {
    blinkSeconds: 20 * 60,
    postureSeconds: 45 * 60,
    waterSeconds: 40 * 60,
  },
  customCountdowns: {},
  customCompletedToday: {},
  activeBreak: null,
  pendingWarning: null,
  dnd: {
    active: false,
    remainingSeconds: 0,
    requestedMinutes: 0,
    appliedMinutes: 0,
    wasClamped: false,
    budgetExhausted: false,
    reason: null,
  },
  idle: {
    isIdle: false,
    idleSeconds: 0,
    justReturnedWithReset: false,
  },
  workHours: {
    outsideWorkHours: false,
    isLateNight: false,
  },
  stats: {
    date: new Date().toISOString().slice(0, 10),
    blinksCompleted: 0,
    postureCompleted: 0,
    waterGlasses: 0,
    customCompleted: 0,
    remindersSkipped: 0,
    dndSecondsUsedToday: 0,
  },
  dndJustExpired: false,
};

let browserPreviewState: EngineSnapshot = structuredClone(DEFAULT_SNAPSHOT);

function sanitizeCustomReminders(
  items: CustomReminderConfig[],
): CustomReminderConfig[] {
  return items.slice(0, 12).map((item) => ({
    ...item,
    title: item.title.trim() || "Custom Break",
    tip: item.tip.trim(),
    icon: item.icon.trim() || "bell",
    intervalMinutes: Math.max(1, Math.min(240, Math.round(item.intervalMinutes || 1))),
    breakSeconds: Math.max(5, Math.min(900, Math.round(item.breakSeconds || 5))),
  }));
}

function syncPreviewCustomCountdowns(config: AppConfig): void {
  const nextCountdowns: Record<string, number> = {};
  for (const item of config.customReminders) {
    const existing = browserPreviewState.customCountdowns[item.id];
    const maxSecs = item.intervalMinutes * 60;
    nextCountdowns[item.id] =
      typeof existing === "number" ? Math.min(existing, maxSecs) : maxSecs;
  }
  browserPreviewState.customCountdowns = nextCountdowns;
}

function buildPreviewHistory(days: number): DailyRecord[] {
  const count = Math.max(1, Math.min(30, days));
  const records: DailyRecord[] = [];
  const todayStats = browserPreviewState.stats;

  for (let offset = 0; offset < count; offset += 1) {
    if (offset === 0) {
      records.push({
        date: todayStats.date,
        blinksCompleted: todayStats.blinksCompleted,
        postureCompleted: todayStats.postureCompleted,
        waterGlasses: todayStats.waterGlasses,
        customCompleted: todayStats.customCompleted,
        remindersSkipped: todayStats.remindersSkipped,
        dndSecondsUsed: todayStats.dndSecondsUsedToday,
      });
      continue;
    }

    const d = new Date();
    d.setDate(d.getDate() - offset);
    const iso = d.toISOString().slice(0, 10);
    records.push({
      date: iso,
      blinksCompleted: Math.max(0, 14 - offset),
      postureCompleted: Math.max(0, 6 - (offset % 3)),
      waterGlasses: Math.max(2, 8 - (offset % 4)),
      customCompleted: Math.max(0, 3 - (offset % 3)),
      remindersSkipped: offset % 2,
      dndSecondsUsed: (offset % 3) * 15 * 60,
    });
  }

  return records;
}

export async function getState(): Promise<EngineSnapshot> {
  if (isTauriRuntime()) {
    return invoke<EngineSnapshot>("get_state");
  }
  return structuredClone(browserPreviewState);
}

export async function updateConfig(
  config: AppConfig,
): Promise<EngineSnapshot> {
  if (isTauriRuntime()) {
    return invoke<EngineSnapshot>("update_config", { config });
  }
  const normalized: AppConfig = {
    ...structuredClone(config),
    customReminders: sanitizeCustomReminders(config.customReminders),
  };
  browserPreviewState.config = normalized;
  syncPreviewCustomCountdowns(normalized);
  return structuredClone(browserPreviewState);
}

export async function startDnd(
  minutes: number,
  reason?: string,
): Promise<[DndState, EngineSnapshot]> {
  if (isTauriRuntime()) {
    return invoke<[DndState, EngineSnapshot]>("start_dnd", {
      minutes,
      reason: reason ?? null,
    });
  }
  const maxMin = browserPreviewState.config.dnd.maxDurationMinutes;
  const clamped = Math.min(Math.max(1, minutes), maxMin);
  const dnd: DndState = {
    active: true,
    remainingSeconds: clamped * 60,
    requestedMinutes: minutes,
    appliedMinutes: clamped,
    wasClamped: minutes > maxMin,
    budgetExhausted: false,
    reason: reason ?? null,
  };
  browserPreviewState.dnd = dnd;
  return [dnd, structuredClone(browserPreviewState)];
}

export async function stopDnd(): Promise<EngineSnapshot> {
  if (isTauriRuntime()) {
    return invoke<EngineSnapshot>("stop_dnd");
  }
  browserPreviewState.dnd.active = false;
  browserPreviewState.dnd.remainingSeconds = 0;
  return structuredClone(browserPreviewState);
}

export async function completeBreak(): Promise<EngineSnapshot> {
  if (isTauriRuntime()) {
    return invoke<EngineSnapshot>("complete_break");
  }
  const active = browserPreviewState.activeBreak;
  if (active) {
    if (active.kind === "blink") {
      browserPreviewState.stats.blinksCompleted += 1;
      browserPreviewState.countdowns.blinkSeconds =
        browserPreviewState.config.blink.intervalMinutes * 60;
    } else if (active.kind === "posture") {
      browserPreviewState.stats.postureCompleted += 1;
      browserPreviewState.countdowns.postureSeconds =
        browserPreviewState.config.posture.intervalMinutes * 60;
    } else if (active.kind === "water") {
      browserPreviewState.stats.waterGlasses += 1;
      browserPreviewState.countdowns.waterSeconds =
        browserPreviewState.config.water.intervalMinutes * 60;
    } else if (active.kind === "custom" && active.customId) {
      browserPreviewState.stats.customCompleted += 1;
      browserPreviewState.customCompletedToday[active.customId] =
        (browserPreviewState.customCompletedToday[active.customId] ?? 0) + 1;
      const cfg = browserPreviewState.config.customReminders.find(
        (r) => r.id === active.customId,
      );
      if (cfg) {
        browserPreviewState.customCountdowns[cfg.id] = cfg.intervalMinutes * 60;
      }
    }
  }
  browserPreviewState.activeBreak = null;
  return structuredClone(browserPreviewState);
}

export async function skipBreak(): Promise<EngineSnapshot> {
  if (isTauriRuntime()) {
    return invoke<EngineSnapshot>("skip_break");
  }
  if (browserPreviewState.activeBreak) {
    browserPreviewState.stats.remindersSkipped += 1;
  }
  browserPreviewState.activeBreak = null;
  return structuredClone(browserPreviewState);
}

export async function snoozeBreak(): Promise<EngineSnapshot> {
  if (isTauriRuntime()) {
    return invoke<EngineSnapshot>("snooze_break");
  }
  browserPreviewState.activeBreak = null;
  return structuredClone(browserPreviewState);
}

export async function delayWarning(minutes = 2): Promise<EngineSnapshot> {
  if (isTauriRuntime()) {
    return invoke<EngineSnapshot>("delay_warning", { minutes });
  }
  const warning = browserPreviewState.pendingWarning;
  if (warning) {
    const added = Math.max(1, minutes) * 60;
    if (warning.kind === "blink") {
      browserPreviewState.countdowns.blinkSeconds += added;
    } else if (warning.kind === "posture") {
      browserPreviewState.countdowns.postureSeconds += added;
    } else if (warning.kind === "water") {
      browserPreviewState.countdowns.waterSeconds += added;
    } else if (warning.kind === "custom" && warning.customId) {
      browserPreviewState.customCountdowns[warning.customId] =
        (browserPreviewState.customCountdowns[warning.customId] ?? 0) + added;
    }
    browserPreviewState.pendingWarning = null;
  }
  return structuredClone(browserPreviewState);
}

export async function getHistory(days = 7): Promise<DailyRecord[]> {
  if (isTauriRuntime()) {
    return invoke<DailyRecord[]>("get_history", { days });
  }
  return buildPreviewHistory(days);
}

export async function logWater(): Promise<EngineSnapshot> {
  if (isTauriRuntime()) {
    return invoke<EngineSnapshot>("log_water");
  }
  browserPreviewState.stats.waterGlasses += 1;
  return structuredClone(browserPreviewState);
}

export async function triggerTestBreak(
  kind: BuiltinReminderKind,
): Promise<EngineSnapshot> {
  if (isTauriRuntime()) {
    return invoke<EngineSnapshot>("trigger_test_break", { kind });
  }
  const cfg = browserPreviewState.config[kind];
  browserPreviewState.pendingWarning = null;
  browserPreviewState.activeBreak = {
    kind,
    popupStyle: cfg.popupStyle,
    soundEnabled: cfg.soundEnabled,
    remainingSeconds: cfg.breakSeconds,
    totalSeconds: cfg.breakSeconds,
    awaitingAck: false,
    title:
      kind === "blink"
        ? "Blink & Rest Your Eyes"
        : kind === "posture"
          ? "Stand Up & Stretch Your Back"
          : "Hydration Break",
    subtitle: "Preview mode",
    tip: "Running in browser preview mode.",
    customId: null,
    icon: kind === "blink" ? "eye" : kind === "posture" ? "posture" : "water",
  };
  return structuredClone(browserPreviewState);
}

export async function triggerCustomBreak(id: string): Promise<EngineSnapshot> {
  if (isTauriRuntime()) {
    return invoke<EngineSnapshot>("trigger_custom_break", { id });
  }
  const item = browserPreviewState.config.customReminders.find(
    (r) => r.id === id,
  );
  if (!item) {
    return structuredClone(browserPreviewState);
  }
  browserPreviewState.pendingWarning = null;
  browserPreviewState.activeBreak = {
    kind: "custom",
    popupStyle: item.popupStyle,
    soundEnabled: item.soundEnabled,
    remainingSeconds: item.breakSeconds,
    totalSeconds: item.breakSeconds,
    awaitingAck: false,
    title: item.title,
    subtitle: "Custom reminder",
    tip: item.tip || "Take a quick mindful pause.",
    customId: item.id,
    icon: item.icon,
  };
  return structuredClone(browserPreviewState);
}

export async function togglePause(): Promise<EngineSnapshot> {
  if (isTauriRuntime()) {
    return invoke<EngineSnapshot>("toggle_pause");
  }
  browserPreviewState.config.paused = !browserPreviewState.config.paused;
  return structuredClone(browserPreviewState);
}

export async function subscribeState(
  onUpdate: (snapshot: EngineSnapshot) => void,
): Promise<UnlistenFn> {
  if (isTauriRuntime()) {
    return listen<EngineSnapshot>("state-updated", (event) => {
      onUpdate(event.payload);
    });
  }
  return () => {};
}

export async function getAutostartEnabled(): Promise<boolean> {
  if (isTauriRuntime()) {
    try {
      return await isAutostartEnabled();
    } catch {
      return false;
    }
  }
  return false;
}

export async function setAutostartEnabled(enabled: boolean): Promise<boolean> {
  if (isTauriRuntime()) {
    if (enabled) {
      await enableAutostart();
    } else {
      await disableAutostart();
    }
    return await isAutostartEnabled();
  }
  return enabled;
}
