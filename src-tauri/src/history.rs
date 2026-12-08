use std::fs;
use std::io;
use std::path::Path;

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

use crate::engine::DailyStats;

#[allow(dead_code)]
pub const MAX_RETENTION_DAYS: i64 = 30;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DailyRecord {
    pub date: String,
    pub blinks_completed: u32,
    pub posture_completed: u32,
    pub water_glasses: u32,
    #[serde(default)]
    pub custom_completed: u32,
    pub reminders_skipped: u32,
    pub dnd_seconds_used: u32,
}

impl From<&DailyStats> for DailyRecord {
    fn from(stats: &DailyStats) -> Self {
        Self {
            date: stats.date.clone(),
            blinks_completed: stats.blinks_completed,
            posture_completed: stats.posture_completed,
            water_glasses: stats.water_glasses,
            custom_completed: stats.custom_completed,
            reminders_skipped: stats.reminders_skipped,
            dnd_seconds_used: stats.dnd_seconds_used_today,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HistoryStore {
    #[serde(default)]
    pub records: Vec<DailyRecord>,
}

impl HistoryStore {
    #[allow(dead_code)]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn load(path: &Path) -> Self {
        let Ok(raw) = fs::read_to_string(path) else {
            return Self::default();
        };
        let Ok(mut store) = serde_json::from_str::<HistoryStore>(&raw) else {
            return Self::default();
        };
        store.sort_newest_first();
        store
    }

    pub fn save(&self, path: &Path) -> io::Result<()> {
        if let Some(parent) = path.parent() {
            if !parent.as_os_str().is_empty() {
                fs::create_dir_all(parent)?;
            }
        }
        let json = serde_json::to_string_pretty(self)
            .map_err(|err| io::Error::new(io::ErrorKind::InvalidData, err))?;
        fs::write(path, json)
    }

    pub fn upsert_day(&mut self, stats: &DailyStats) {
        let record = DailyRecord::from(stats);
        if let Some(existing) = self.records.iter_mut().find(|r| r.date == record.date) {
            *existing = record;
        } else {
            self.records.push(record);
        }

        let anchor_date = self
            .records
            .iter()
            .filter_map(|r| NaiveDate::parse_from_str(&r.date, "%Y-%m-%d").ok())
            .max()
            .map(|d| d.format("%Y-%m-%d").to_string())
            .unwrap_or_else(|| stats.date.clone());

        self.prune_older_than(&anchor_date, MAX_RETENTION_DAYS);
        self.sort_newest_first();
    }

    pub fn recent_days(&self, limit: usize) -> Vec<DailyRecord> {
        let mut sorted = self.records.clone();
        sorted.sort_by(|a, b| b.date.cmp(&a.date));
        sorted.truncate(limit);
        sorted
    }

    pub fn prune_older_than(&mut self, reference_date: &str, max_age_days: i64) {
        let Ok(anchor) = NaiveDate::parse_from_str(reference_date, "%Y-%m-%d") else {
            return;
        };

        self.records.retain(|record| {
            let Ok(date) = NaiveDate::parse_from_str(&record.date, "%Y-%m-%d") else {
                return false;
            };
            anchor.signed_duration_since(date).num_days() <= max_age_days
        });
    }

    fn sort_newest_first(&mut self) {
        self.records.sort_by(|a, b| b.date.cmp(&a.date));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn make_stats(date: &str, blinks: u32, posture: u32, water: u32, skipped: u32, dnd: u32) -> DailyStats {
        DailyStats {
            date: date.to_string(),
            blinks_completed: blinks,
            posture_completed: posture,
            water_glasses: water,
            custom_completed: 2,
            reminders_skipped: skipped,
            dnd_seconds_used_today: dnd,
        }
    }

    fn temp_history_path(name: &str) -> std::path::PathBuf {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        std::env::temp_dir()
            .join(format!("ergobreak_history_test_{}_{}", name, nonce))
            .join("history.json")
    }

    #[test]
    fn upsert_inserts_and_updates_existing_day() {
        let mut store = HistoryStore::new();

        store.upsert_day(&make_stats("2026-12-01", 4, 2, 5, 1, 300));
        store.upsert_day(&make_stats("2026-12-02", 6, 3, 7, 0, 600));
        assert_eq!(store.records.len(), 2);

        // Update an existing day instead of duplicating it
        store.upsert_day(&make_stats("2026-12-01", 8, 4, 6, 2, 450));
        assert_eq!(store.records.len(), 2);

        let recent = store.recent_days(10);
        assert_eq!(recent[0].date, "2026-12-02");
        assert_eq!(recent[1].date, "2026-12-01");
        assert_eq!(recent[1].blinks_completed, 8);
        assert_eq!(recent[1].posture_completed, 4);
        assert_eq!(recent[1].water_glasses, 6);
        assert_eq!(recent[1].reminders_skipped, 2);
        assert_eq!(recent[1].dnd_seconds_used, 450);
    }

    #[test]
    fn recent_days_returns_newest_first_and_respects_limit() {
        let mut store = HistoryStore::new();
        // Insert out of chronological order
        store.upsert_day(&make_stats("2026-11-28", 1, 0, 1, 0, 0));
        store.upsert_day(&make_stats("2026-12-02", 5, 2, 4, 0, 120));
        store.upsert_day(&make_stats("2026-11-30", 3, 1, 2, 1, 60));
        store.upsert_day(&make_stats("2026-12-01", 4, 2, 3, 0, 90));

        let top_two = store.recent_days(2);
        assert_eq!(top_two.len(), 2);
        assert_eq!(top_two[0].date, "2026-12-02");
        assert_eq!(top_two[1].date, "2026-12-01");

        assert!(store.recent_days(0).is_empty());
    }

    #[test]
    fn prunes_entries_older_than_30_days() {
        let mut store = HistoryStore::new();
        // Seed old and boundary dates directly so earlier upserts do not pre-prune them
        store.records.push(DailyRecord::from(&make_stats("2026-10-31", 1, 0, 0, 0, 0))); // 32 days before 2026-12-02
        store.records.push(DailyRecord::from(&make_stats("2026-11-01", 2, 0, 0, 0, 0))); // 31 days before 2026-12-02
        store.records.push(DailyRecord::from(&make_stats("2026-11-02", 3, 0, 0, 0, 0))); // exactly 30 days before 2026-12-02
        store.records.push(DailyRecord::from(&make_stats("2026-12-01", 4, 0, 0, 0, 0))); // 1 day before 2026-12-02

        store.upsert_day(&make_stats("2026-12-02", 5, 1, 2, 0, 30));

        let dates: Vec<&str> = store.records.iter().map(|r| r.date.as_str()).collect();
        assert_eq!(dates, vec!["2026-12-02", "2026-12-01", "2026-11-02"]);
    }

    #[test]
    fn load_save_roundtrip_and_camel_case_json() {
        let path = temp_history_path("roundtrip");

        // Missing file loads cleanly as empty store
        let empty = HistoryStore::load(&path);
        assert!(empty.records.is_empty());

        let mut store = HistoryStore::new();
        store.upsert_day(&make_stats("2026-12-01", 7, 3, 8, 1, 900));
        store.upsert_day(&make_stats("2026-12-02", 2, 1, 4, 0, 120));
        store.save(&path).expect("save history json");

        let raw = fs::read_to_string(&path).expect("read saved json");
        assert!(raw.contains("\"blinksCompleted\""));
        assert!(raw.contains("\"postureCompleted\""));
        assert!(raw.contains("\"waterGlasses\""));
        assert!(raw.contains("\"customCompleted\""));
        assert!(raw.contains("\"remindersSkipped\""));
        assert!(raw.contains("\"dndSecondsUsed\""));

        let loaded = HistoryStore::load(&path);
        assert_eq!(loaded, store);
        assert_eq!(loaded.recent_days(7).len(), 2);

        if let Some(parent) = path.parent() {
            let _ = fs::remove_dir_all(parent);
        }
    }

    #[test]
    fn load_returns_empty_store_on_corrupt_json() {
        let path = temp_history_path("corrupt");
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).expect("create temp dir");
        }
        fs::write(&path, "{ not valid json").expect("write corrupt file");

        let loaded = HistoryStore::load(&path);
        assert!(loaded.records.is_empty());

        if let Some(parent) = path.parent() {
            let _ = fs::remove_dir_all(parent);
        }
    }
}
