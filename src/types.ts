export type ReminderKind = "blink" | "posture" | "water";

export type PopupStyle = "overlay" | "corner";

export interface ReminderConfig {
  enabled: boolean;
  intervalMinutes: number;
  breakSeconds: number;
  popupStyle: PopupStyle;
  soundEnabled: boolean;
}

export interface DndConfig {
  maxDurationMinutes: number;
  defaultDurationMinutes: number;
  dailyDndBudgetMinutes: number;
  catchUpAfterDnd: boolean;
}

export interface IdleConfig {
  enabled: boolean;
  pauseAfterMinutes: number;
  resetAfterMinutes: number;
}

export interface IdleState {
  isIdle: boolean;
  idleSeconds: number;
  justReturnedWithReset: boolean;
}

export interface AppConfig {
  blink: ReminderConfig;
  posture: ReminderConfig;
  water: ReminderConfig;
  dnd: DndConfig;
  idle: IdleConfig;
  snoozeMinutes: number;
  waterGoalGlasses: number;
  paused: boolean;
  startMinimized: boolean;
  requireAck: boolean;
}

export interface ActiveBreak {
  kind: ReminderKind;
  popupStyle: PopupStyle;
  soundEnabled: boolean;
  remainingSeconds: number;
  totalSeconds: number;
  awaitingAck: boolean;
  title: string;
  subtitle: string;
  tip: string;
}

export interface DndState {
  active: boolean;
  remainingSeconds: number;
  requestedMinutes: number;
  appliedMinutes: number;
  wasClamped: boolean;
  budgetExhausted: boolean;
  reason?: string | null;
}

export interface DailyStats {
  date: string;
  blinksCompleted: number;
  postureCompleted: number;
  waterGlasses: number;
  remindersSkipped: number;
  dndSecondsUsedToday: number;
}

export interface CountdownSet {
  blinkSeconds: number;
  postureSeconds: number;
  waterSeconds: number;
}

export interface EngineSnapshot {
  config: AppConfig;
  countdowns: CountdownSet;
  activeBreak: ActiveBreak | null;
  dnd: DndState;
  idle: IdleState;
  stats: DailyStats;
  dndJustExpired: boolean;
}

export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
