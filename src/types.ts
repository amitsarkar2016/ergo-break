export type BuiltinReminderKind = "blink" | "posture" | "water";

export type ReminderKind = BuiltinReminderKind | "custom";

export type PopupStyle = "overlay" | "corner";

export interface ReminderConfig {
  enabled: boolean;
  intervalMinutes: number;
  breakSeconds: number;
  popupStyle: PopupStyle;
  soundEnabled: boolean;
}

export interface CustomReminderConfig {
  id: string;
  title: string;
  tip: string;
  icon: string;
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
  autoDndFullscreen: boolean;
}

export interface IdleConfig {
  enabled: boolean;
  pauseAfterMinutes: number;
  resetAfterMinutes: number;
}

export interface WorkHoursConfig {
  enabled: boolean;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  lateNightAlertHour: number;
}

export interface IdleState {
  isIdle: boolean;
  idleSeconds: number;
  justReturnedWithReset: boolean;
}

export interface WorkHoursState {
  outsideWorkHours: boolean;
  isLateNight: boolean;
}

export interface PendingWarning {
  kind: ReminderKind;
  secondsUntilBreak: number;
  customId?: string | null;
  title: string;
}

export interface AppConfig {
  blink: ReminderConfig;
  posture: ReminderConfig;
  water: ReminderConfig;
  customReminders: CustomReminderConfig[];
  dnd: DndConfig;
  idle: IdleConfig;
  workHours: WorkHoursConfig;
  snoozeMinutes: number;
  waterGoalGlasses: number;
  paused: boolean;
  startMinimized: boolean;
  requireAck: boolean;
  preBreakWarningSeconds: number;
  soundVolume: number;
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
  customId?: string | null;
  icon?: string | null;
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
  customCompleted: number;
  remindersSkipped: number;
  dndSecondsUsedToday: number;
}

export interface DailyRecord {
  date: string;
  blinksCompleted: number;
  postureCompleted: number;
  waterGlasses: number;
  customCompleted: number;
  remindersSkipped: number;
  dndSecondsUsed: number;
}

export interface CountdownSet {
  blinkSeconds: number;
  postureSeconds: number;
  waterSeconds: number;
}

export interface EngineSnapshot {
  config: AppConfig;
  countdowns: CountdownSet;
  customCountdowns: Record<string, number>;
  customCompletedToday: Record<string, number>;
  activeBreak: ActiveBreak | null;
  pendingWarning: PendingWarning | null;
  dnd: DndState;
  idle: IdleState;
  workHours: WorkHoursState;
  stats: DailyStats;
  dndJustExpired: boolean;
}

export type UpdaterStatus =
  | "idle"
  | "checking"
  | "up-to-date"
  | "available"
  | "downloading"
  | "installing"
  | "error";

export interface AvailableUpdateInfo {
  version: string;
  currentVersion: string;
  body: string | null;
  date: string | null;
}

export interface UpdateDownloadProgress {
  downloadedBytes: number;
  contentLength: number | null;
  percent: number | null;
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
