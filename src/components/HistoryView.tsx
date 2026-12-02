import { useEffect, useMemo, useState } from "react";
import { getHistory } from "../lib/bridge";
import type { DailyRecord, DailyStats } from "../types";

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
    stats.remindersSkipped,
    stats.dndSecondsUsedToday,
  ]);

  const totals = useMemo(() => {
    return records.reduce(
      (acc, r) => ({
        blinks: acc.blinks + r.blinksCompleted,
        posture: acc.posture + r.postureCompleted,
        water: acc.water + r.waterGlasses,
        dndMinutes: acc.dndMinutes + Math.round(r.dndSecondsUsed / 60),
      }),
      { blinks: 0, posture: 0, water: 0, dndMinutes: 0 },
    );
  }, [records]);

  return (
    <div className="history-view">
      <section className="history-summary-grid" aria-label="7-day totals">
        <div className="panel history-stat-card">
          <span className="muted-caption">Eye Breaks (7d)</span>
          <strong className="history-stat-value">{totals.blinks}</strong>
        </div>
        <div className="panel history-stat-card">
          <span className="muted-caption">Posture Stretches (7d)</span>
          <strong className="history-stat-value">{totals.posture}</strong>
        </div>
        <div className="panel history-stat-card">
          <span className="muted-caption">Water Glasses (7d)</span>
          <strong className="history-stat-value">{totals.water}</strong>
        </div>
        <div className="panel history-stat-card">
          <span className="muted-caption">DND Time (7d)</span>
          <strong className="history-stat-value">{totals.dndMinutes}m</strong>
        </div>
      </section>

      <section className="panel history-table-card">
        <div className="history-table-head">
          <div className="section-title">7-Day Habit Breakdown</div>
          <span className="muted-caption">
            Daily water target: {waterGoalGlasses} glasses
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
                  <th>Day</th>
                  <th className="num-col">Eye Breaks</th>
                  <th className="num-col">Stretches</th>
                  <th>Water</th>
                  <th className="num-col">DND</th>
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
