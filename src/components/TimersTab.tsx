import { useState, type ReactNode } from "react";
import {
  logWater,
  startDnd,
  stopDnd,
  triggerCustomBreak,
  triggerTestBreak,
} from "../lib/bridge";
import {
  formatMmSs,
  type AppConfig,
  type BuiltinReminderKind,
  type EngineSnapshot,
  type PopupStyle,
} from "../types";
import { MoonIcon, PlayIcon, PlusIcon, ReminderGlyph } from "./Icons";

interface TimersTabProps {
  snapshot: EngineSnapshot;
  draft: AppConfig;
  onSnapshot: (next: EngineSnapshot) => void;
  onToggleBuiltin: (kind: BuiltinReminderKind, enabled: boolean) => void;
  onToggleCustom: (id: string, enabled: boolean) => void;
  onManageReminders: () => void;
}

interface TimerCardView {
  key: string;
  title: string;
  icon: string;
  enabled: boolean;
  intervalMinutes: number;
  breakSeconds: number;
  popupStyle: PopupStyle;
  remaining: number;
  summary: string;
  onToggle: (enabled: boolean) => void;
  action: ReactNode;
}

const BUILTIN_ITEMS: Array<{
  kind: BuiltinReminderKind;
  title: string;
  icon: string;
}> = [
  { kind: "blink", title: "Blink & Eyes", icon: "eye" },
  { kind: "posture", title: "Stand & Back", icon: "posture" },
  { kind: "water", title: "Drink Water", icon: "water" },
];

export function TimersTab({
  snapshot,
  draft,
  onSnapshot,
  onToggleBuiltin,
  onToggleCustom,
  onManageReminders,
}: TimersTabProps) {
  const [customDndMins, setCustomDndMins] = useState<number>(
    draft.dnd.defaultDurationMinutes,
  );
  const [dndReason, setDndReason] = useState<string>("");
  const [dndNotice, setDndNotice] = useState<string>("");

  const maxDndCap = draft.dnd.maxDurationMinutes;
  const budgetMins = draft.dnd.dailyDndBudgetMinutes;
  const dndUsedMins = Math.floor(snapshot.stats.dndSecondsUsedToday / 60);

  const handleStartDnd = async (minutes: number) => {
    const [dndState, updated] = await startDnd(
      minutes,
      dndReason.trim() || undefined,
    );
    onSnapshot(updated);

    if (dndState.budgetExhausted) {
      setDndNotice(`Daily DND limit (${budgetMins}m) reached for today.`);
    } else if (dndState.wasClamped) {
      setDndNotice(
        `Requested ${dndState.requestedMinutes}m; capped at ${dndState.appliedMinutes}m.`,
      );
    } else {
      setDndNotice("");
    }
  };

  const handleStopDnd = async () => {
    onSnapshot(await stopDnd());
    setDndNotice("");
  };

  const builtinCards: TimerCardView[] = BUILTIN_ITEMS.map(({ kind, title, icon }) => {
    const cfg = draft[kind];
    const remaining =
      kind === "blink"
        ? snapshot.countdowns.blinkSeconds
        : kind === "posture"
          ? snapshot.countdowns.postureSeconds
          : snapshot.countdowns.waterSeconds;
    const summary =
      kind === "blink"
        ? `${snapshot.stats.blinksCompleted} done today`
        : kind === "posture"
          ? `${snapshot.stats.postureCompleted} done today`
          : `${snapshot.stats.waterGlasses} / ${draft.waterGoalGlasses} glasses`;

    return {
      key: kind,
      title,
      icon,
      enabled: cfg.enabled,
      intervalMinutes: cfg.intervalMinutes,
      breakSeconds: cfg.breakSeconds,
      popupStyle: cfg.popupStyle,
      remaining,
      summary,
      onToggle: (checked) => onToggleBuiltin(kind, checked),
      action:
        kind === "water" ? (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={async () => onSnapshot(await logWater())}
          >
            <PlusIcon size={14} />
            <span>1 Glass</span>
          </button>
        ) : (
          <button
            type="button"
            className="icon-link-btn"
            title={`Preview ${title}`}
            onClick={async () => onSnapshot(await triggerTestBreak(kind))}
          >
            <PlayIcon size={13} />
            <span>Run</span>
          </button>
        ),
    };
  });

  const customCards: TimerCardView[] = draft.customReminders.map((item) => ({
    key: item.id,
    title: item.title,
    icon: item.icon,
    enabled: item.enabled,
    intervalMinutes: item.intervalMinutes,
    breakSeconds: item.breakSeconds,
    popupStyle: item.popupStyle,
    remaining: snapshot.customCountdowns?.[item.id] ?? item.intervalMinutes * 60,
    summary: `${snapshot.customCompletedToday?.[item.id] ?? 0} done today`,
    onToggle: (checked) => onToggleCustom(item.id, checked),
    action: (
      <button
        type="button"
        className="icon-link-btn"
        title={`Preview ${item.title}`}
        onClick={async () => onSnapshot(await triggerCustomBreak(item.id))}
      >
        <PlayIcon size={13} />
        <span>Run</span>
      </button>
    ),
  }));

  const allCards = [...builtinCards, ...customCards];

  return (
    <div className="tab-stack">
      <section
        className={`panel dnd-bar ${snapshot.dnd.active ? "dnd-on" : ""}`}
        aria-label="Do Not Disturb"
      >
        <div className="dnd-bar-main">
          <div className="dnd-bar-title">
            <span className={`icon-badge ${snapshot.dnd.active ? "is-warn" : ""}`}>
              <MoonIcon size={17} />
            </span>
            <div>
              <strong>
                {snapshot.dnd.active
                  ? `Do Not Disturb · ${formatMmSs(snapshot.dnd.remainingSeconds)}`
                  : "Do Not Disturb"}
              </strong>
              <span className="muted-caption dnd-meta">
                Cap {maxDndCap}m · Used {dndUsedMins}
                {budgetMins > 0 ? `/${budgetMins}m` : "m"}
                {snapshot.dnd.active && snapshot.dnd.reason
                  ? ` · ${snapshot.dnd.reason}`
                  : ""}
              </span>
            </div>
          </div>

          {snapshot.dnd.active ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void handleStopDnd()}
            >
              End DND
            </button>
          ) : (
            <div className="dnd-bar-controls">
              <div className="dnd-quick-group">
                {[15, 30, maxDndCap].map((mins, idx) => (
                  <button
                    key={`${mins}-${idx}`}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleStartDnd(mins)}
                  >
                    {idx === 2 ? `${mins}m Max` : `${mins}m`}
                  </button>
                ))}
              </div>

              <div className="dnd-custom-inline">
                <input
                  type="text"
                  className="input-text input-compact"
                  placeholder="Note (e.g. Call)"
                  value={dndReason}
                  onChange={(e) => setDndReason(e.target.value)}
                />
                <input
                  type="number"
                  min={1}
                  max={240}
                  aria-label="Custom DND minutes"
                  className="input-num input-compact"
                  value={customDndMins}
                  onChange={(e) =>
                    setCustomDndMins(Math.max(1, Number(e.target.value) || 1))
                  }
                />
                <span className="muted-caption">m</span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void handleStartDnd(customDndMins)}
                >
                  Start
                </button>
              </div>
            </div>
          )}
        </div>

        {(dndNotice || snapshot.dndJustExpired) && (
          <div className="notice-bar">
            {dndNotice || "DND ended automatically — reminders have resumed."}
          </div>
        )}
      </section>

      <section className="timers-grid" aria-label="Reminder countdowns">
        {allCards.map((card) => {
          const total = card.intervalMinutes * 60;
          const pct =
            total > 0
              ? Math.min(100, Math.max(0, ((total - card.remaining) / total) * 100))
              : 0;

          return (
            <article
              key={card.key}
              className={`panel timer-card ${!card.enabled ? "is-disabled" : ""}`}
            >
              <div className="timer-card-top">
                <div className="card-identity">
                  <span className="icon-badge is-accent">
                    <ReminderGlyph icon={card.icon} size={18} />
                  </span>
                  <div className="card-titles">
                    <h2 title={card.title}>{card.title}</h2>
                    <span className="muted-caption">
                      Every {card.intervalMinutes}m · {card.breakSeconds}s
                    </span>
                  </div>
                </div>
                <label className="toggle" title={`Toggle ${card.title}`}>
                  <input
                    type="checkbox"
                    checked={card.enabled}
                    onChange={(e) => card.onToggle(e.target.checked)}
                  />
                  <span className="toggle-track" />
                </label>
              </div>

              <div className="timer-readout">
                <span className="timer-clock">
                  {card.enabled ? formatMmSs(card.remaining) : "Off"}
                </span>
                <span className="timer-meta">{card.popupStyle}</span>
              </div>

              <div className="meter-track">
                <div
                  className="meter-fill"
                  style={{ width: `${card.enabled ? pct : 0}%` }}
                />
              </div>

              <div className="timer-card-foot">
                <span className="muted-caption">{card.summary}</span>
                {card.action}
              </div>
            </article>
          );
        })}

        {draft.customReminders.length === 0 && (
          <button
            type="button"
            className="panel timer-add-tile"
            onClick={onManageReminders}
          >
            <PlusIcon size={20} />
            <strong>Add Custom Reminder</strong>
            <span className="muted-caption">
              Breathing, jaw check, wrist stretch
            </span>
          </button>
        )}
      </section>
    </div>
  );
}
