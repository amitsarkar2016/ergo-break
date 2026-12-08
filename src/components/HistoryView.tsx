import { useEffect, useMemo, useState } from "react";
import { getHistory } from "../lib/bridge";
import type { DailyRecord, DailyStats } from "../types";
import {
  BellIcon,
  CalendarIcon,
  EyeIcon,
  MoonIcon,
  PostureIcon,
  WaterIcon,
} from "./Icons";

interface HistoryViewProps {
  stats: DailyStats;
  waterGoalGlasses: number;
}

function formatDayLabel(isoDate: string): string {
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  if (isoDate === todayIso) return "Today";

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isoDate === yesterday.toISOString().slice(0, 10)) return "Yesterday";

  const parsed = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function statsToRecord(stats: DailyStats): DailyRecord {
  return {
    date: stats.date,
    blinksCompleted: stats.blinksCompleted,
    postureCompleted: stats.postureCompleted,
    waterGlasses: stats.waterGlasses,
    customCompleted: stats.customCompleted ?? 0,
    remindersSkipped: stats.remindersSkipped,
    dndSecondsUsed: stats.dndSecondsUsedToday,
  };
}

export function HistoryView({ stats, waterGoalGlasses }: HistoryViewProps) {
  const [records, setRecords] = useState<DailyRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    void getHistory(7)
      .then((rows) => {
        if (!active) return;
        const hasToday = rows.some((r) => r.date === stats.date);
        const merged = hasToday
          ? rows.map((r) => (r.date === stats.date ? statsToRecord(stats) : r))
          : [statsToRecord(stats), ...rows].slice(0, 7);
        setRecords(merged);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setRecords([statsToRecord(stats)]);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    stats.date,
    stats.blinksCompleted,
    stats.postureCompleted,
    stats.waterGlasses,
    stats.customCompleted,
    stats.remindersSkipped,
    stats.dndSecondsUsedToday,
  ]);

  const totals = useMemo(() => {
    return records.reduce(
      (acc, r) => ({
        blinks: acc.blinks + r.blinksCompleted,
        posture: acc.posture + r.postureCompleted,
        water: acc.water + r.waterGlasses,
        custom: acc.custom + (r.customCompleted ?? 0),
        dndMinutes: acc.dndMinutes + Math.round(r.dndSecondsUsed / 60),
      }),
      { blinks: 0, posture: 0, water: 0, custom: 0, dndMinutes: 0 },
    );
  }, [records]);

  return (
    <div className="tab-stack">
      <section className="history-summary-grid" aria-label="7-day totals">
        <div className="panel history-stat-card">
          <div className="history-stat-head">
            <EyeIcon size={16} className="accent-icon" />
            <span className="muted-caption">Eye Breaks</span>
          </div>
          <strong className="history-stat-value">{totals.blinks}</strong>
        </div>

        <div className="panel history-stat-card">
          <div className="history-stat-head">
            <PostureIcon size={16} className="accent-icon" />
            <span className="muted-caption">Stretches</span>
          </div>
          <strong className="history-stat-value">{totals.posture}</strong>
        </div>

        <div className="panel history-stat-card">
          <div className="history-stat-head">
            <WaterIcon size={16} className="accent-icon" />
            <span className="muted-caption">Water Glasses</span>
          </div>
          <strong className="history-stat-value">{totals.water}</strong>
        </div>

        <div className="panel history-stat-card">
          <div className="history-stat-head">
            <BellIcon size={16} className="accent-icon" />
            <span className="muted-caption">Custom Breaks</span>
          </div>
          <strong className="history-stat-value">{totals.custom}</strong>
        </div>

        <div className="panel history-stat-card">
          <div className="history-stat-head">
            <MoonIcon size={16} className="warn-icon" />
            <span className="muted-caption">DND Time</span>
          </div>
          <strong className="history-stat-value">{totals.dndMinutes}m</strong>
        </div>
      </section>

      <section className="panel history-table-card">
        <div className="history-table-head">
          <div className="section-title-icon">
            <CalendarIcon size={16} />
            <span>7-Day Habit Breakdown</span>
          </div>
          <span className="muted-caption">
            Water target: {waterGoalGlasses} / day
          </span>
        </div>

        {loading ? (
          <p className="muted-caption history-empty">Loading 7-day history…</p>
        ) : records.length === 0 ? (
          <p className="muted-caption history-empty">
            No history recorded yet. Complete a break or log water to begin.
          </p>
        ) : (
          <div className="history-table-wrap">
            <table className="history-table">
              <thead>
                <tr>
                  <th>
                    <span className="th-icon-label">
                      <CalendarIcon size={13} />
                      <span>Day</span>
                    </span>
                  </th>
                  <th className="num-col">
                    <span className="th-icon-label is-right">
                      <EyeIcon size={13} />
                      <span>Eyes</span>
                    </span>
                  </th>
                  <th className="num-col">
                    <span className="th-icon-label is-right">
                      <PostureIcon size={13} />
                      <span>Posture</span>
                    </span>
                  </th>
                  <th>
                    <span className="th-icon-label">
                      <WaterIcon size={13} />
                      <span>Water</span>
                    </span>
                  </th>
                  <th className="num-col">
                    <span className="th-icon-label is-right">
                      <BellIcon size={13} />
                      <span>Custom</span>
                    </span>
                  </th>
                  <th className="num-col">
                    <span className="th-icon-label is-right">
                      <MoonIcon size={13} />
                      <span>DND</span>
                    </span>
                  </th>
                  <th className="num-col">Skipped</th>
                </tr>
              </thead>
              <tbody>
                {records.map((row) => {
                  const goal = Math.max(1, waterGoalGlasses);
                  const waterPct = Math.min(100, (row.waterGlasses / goal) * 100);
                  const dndMins = Math.round(row.dndSecondsUsed / 60);

                  return (
                    <tr key={row.date}>
                      <td>
                        <div className="history-day-cell">
                          <span>{formatDayLabel(row.date)}</span>
                          <span className="history-date-sub">{row.date}</span>
                        </div>
                      </td>
                      <td className="num-col">{row.blinksCompleted}</td>
                      <td className="num-col">{row.postureCompleted}</td>
                      <td>
                        <div className="history-water-cell">
                          <span className="history-water-text">
                            {row.waterGlasses}/{goal}
                          </span>
                          <div className="meter-track history-water-bar">
                            <div
                              className="meter-fill"
                              style={{ width: `${waterPct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="num-col">{row.customCompleted ?? 0}</td>
                      <td className="num-col">{dndMins}m</td>
                      <td className="num-col muted-cell">
                        {row.remindersSkipped}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
