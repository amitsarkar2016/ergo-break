import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  disable as disableAutostart,
  enable as enableAutostart,
  isEnabled as isAutostartEnabled,
} from "@tauri-apps/plugin-autostart";
import type {
  AppConfig,
  DailyRecord,
  DndState,
  EngineSnapshot,
  ReminderKind,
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
    startMinimized: false,
    requireAck: true,
    preBreakWarningSeconds: 10,
    soundVolume: 0.7,
  },
  countdowns: {
    blinkSeconds: 20 * 60,
    postureSeconds: 45 * 60,
    waterSeconds: 40 * 60,
  },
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
    remindersSkipped: 0,
    dndSecondsUsedToday: 0,
  },
  dndJustExpired: false,
};

let browserPreviewState: EngineSnapshot = structuredClone(DEFAULT_SNAPSHOT);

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
  browserPreviewState.config = structuredClone(config);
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
    if (active.kind === "blink") browserPreviewState.stats.blinksCompleted += 1;
    if (active.kind === "posture") {
      browserPreviewState.stats.postureCompleted += 1;
    }
    if (active.kind === "water") browserPreviewState.stats.waterGlasses += 1;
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
    } else {
      browserPreviewState.countdowns.waterSeconds += added;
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
  kind: ReminderKind,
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
