import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  disable as disableAutostart,
  enable as enableAutostart,
  isEnabled as isAutostartEnabled,
} from "@tauri-apps/plugin-autostart";
import type {
  AppConfig,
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
    },
    idle: {
      enabled: true,
      pauseAfterMinutes: 3,
      resetAfterMinutes: 5,
    },
    snoozeMinutes: 5,
    waterGoalGlasses: 8,
    paused: false,
    startMinimized: false,
    requireAck: true,
  },
  countdowns: {
    blinkSeconds: 20 * 60,
    postureSeconds: 45 * 60,
    waterSeconds: 40 * 60,
  },
  activeBreak: null,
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
  browserPreviewState.activeBreak = null;
  return structuredClone(browserPreviewState);
}

export async function skipBreak(): Promise<EngineSnapshot> {
  if (isTauriRuntime()) {
    return invoke<EngineSnapshot>("skip_break");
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
