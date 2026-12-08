use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ReminderKind {
    Blink,
    Posture,
    Water,
    Custom,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PopupStyle {
    Overlay,
    Corner,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReminderConfig {
    pub enabled: bool,
    pub interval_minutes: u32,
    pub break_seconds: u32,
    pub popup_style: PopupStyle,
    pub sound_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DndConfig {
    /// Hard maximum duration for a single DND session (minutes).
    pub max_duration_minutes: u32,
    /// Default quick-toggle duration (minutes), clamped to max_duration_minutes.
    pub default_duration_minutes: u32,
    /// Optional total daily DND budget in minutes (0 = unlimited daily total, per-session cap still applies).
    pub daily_dnd_budget_minutes: u32,
    /// Whether overdue reminders during DND trigger in a staggered catch-up once DND expires.
    pub catch_up_after_dnd: bool,
    /// Automatically trigger short time-capped DND when fullscreen or presentation mode is detected.
    #[serde(default = "default_true")]
    pub auto_dnd_fullscreen: bool,
}

fn default_true() -> bool {
    true
}

fn default_pre_break_warning_seconds() -> u32 {
    10
}

fn default_sound_volume() -> f32 {
    0.7
}

fn default_custom_icon() -> String {
    "bell".to_string()
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomReminderConfig {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub tip: String,
    #[serde(default = "default_custom_icon")]
    pub icon: String,
    pub enabled: bool,
    pub interval_minutes: u32,
    pub break_seconds: u32,
    pub popup_style: PopupStyle,
    pub sound_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkHoursConfig {
    pub enabled: bool,
    pub start_hour: u32,
    pub start_minute: u32,
    pub end_hour: u32,
    pub end_minute: u32,
    pub late_night_alert_hour: u32,
}

impl Default for WorkHoursConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            start_hour: 9,
            start_minute: 0,
            end_hour: 20,
            end_minute: 0,
            late_night_alert_hour: 22,
        }
    }
}

impl WorkHoursConfig {
    pub fn sanitize(&mut self) {
        self.start_hour = self.start_hour.min(23);
        self.start_minute = self.start_minute.min(59);
        self.end_hour = self.end_hour.min(23);
        self.end_minute = self.end_minute.min(59);
        self.late_night_alert_hour = self.late_night_alert_hour.min(23);
    }

    pub fn is_within_work_hours(&self, hour: u32, minute: u32) -> bool {
        if !self.enabled {
            return true;
        }
        let now_mins = (hour.min(23) * 60) + minute.min(59);
        let start_mins = self.start_hour * 60 + self.start_minute;
        let end_mins = self.end_hour * 60 + self.end_minute;
        if start_mins == end_mins {
            true
        } else if start_mins < end_mins {
            now_mins >= start_mins && now_mins < end_mins
        } else {
            now_mins >= start_mins || now_mins < end_mins
        }
    }

    pub fn is_late_night(&self, hour: u32) -> bool {
        if !self.enabled {
            return false;
        }
        let h = hour.min(23);
        h >= self.late_night_alert_hour || h < 4
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IdleConfig {
    pub enabled: bool,
    pub pause_after_minutes: u32,
    pub reset_after_minutes: u32,
}

impl Default for IdleConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            pause_after_minutes: 3,
            reset_after_minutes: 5,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub blink: ReminderConfig,
    pub posture: ReminderConfig,
    pub water: ReminderConfig,
    #[serde(default)]
    pub custom_reminders: Vec<CustomReminderConfig>,
    pub dnd: DndConfig,
    #[serde(default)]
    pub idle: IdleConfig,
    #[serde(default)]
    pub work_hours: WorkHoursConfig,
    /// Seconds before an Overlay break pops up to show a corner heads-up warning (0 = disabled).
    #[serde(default = "default_pre_break_warning_seconds")]
    pub pre_break_warning_seconds: u32,
    /// Chime audio volume in range 0.0..=1.0.
    #[serde(default = "default_sound_volume")]
    pub sound_volume: f32,
    pub snooze_minutes: u32,
    pub water_goal_glasses: u32,
    pub paused: bool,
    #[serde(default = "default_true")]
    pub start_minimized: bool,
    /// When true (default), popups stay visible after break countdown reaches 0 until acknowledged.
    #[serde(default = "default_true")]
    pub require_ack: bool,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            blink: ReminderConfig {
                enabled: true,
                interval_minutes: 20,
                break_seconds: 20,
                popup_style: PopupStyle::Overlay,
                sound_enabled: true,
            },
            posture: ReminderConfig {
                enabled: true,
                interval_minutes: 45,
                break_seconds: 120,
                popup_style: PopupStyle::Overlay,
                sound_enabled: true,
            },
            water: ReminderConfig {
                enabled: true,
                interval_minutes: 40,
                break_seconds: 15,
                popup_style: PopupStyle::Corner,
                sound_enabled: true,
            },
            custom_reminders: Vec::new(),
            dnd: DndConfig {
                max_duration_minutes: 60,
                default_duration_minutes: 25,
                daily_dnd_budget_minutes: 120,
                catch_up_after_dnd: true,
                auto_dnd_fullscreen: true,
            },
            idle: IdleConfig::default(),
            work_hours: WorkHoursConfig::default(),
            pre_break_warning_seconds: 10,
            sound_volume: 0.7,
            snooze_minutes: 5,
            water_goal_glasses: 8,
            paused: false,
            start_minimized: true,
            require_ack: true,
        }
    }
}

impl AppConfig {
    pub fn sanitize(&mut self) {
        self.blink.interval_minutes = self.blink.interval_minutes.clamp(1, 240);
        self.blink.break_seconds = self.blink.break_seconds.clamp(5, 600);

        self.posture.interval_minutes = self.posture.interval_minutes.clamp(1, 240);
        self.posture.break_seconds = self.posture.break_seconds.clamp(10, 900);

        self.water.interval_minutes = self.water.interval_minutes.clamp(1, 240);
        self.water.break_seconds = self.water.break_seconds.clamp(5, 300);

        self.dnd.max_duration_minutes = self.dnd.max_duration_minutes.clamp(5, 180);
        self.dnd.default_duration_minutes = self
            .dnd
            .default_duration_minutes
            .clamp(1, self.dnd.max_duration_minutes);
        if self.dnd.daily_dnd_budget_minutes > 0 {
            self.dnd.daily_dnd_budget_minutes = self
                .dnd
                .daily_dnd_budget_minutes
                .clamp(self.dnd.max_duration_minutes, 480);
        }

        self.idle.pause_after_minutes = self.idle.pause_after_minutes.clamp(1, 30);
        self.idle.reset_after_minutes = self
            .idle
            .reset_after_minutes
            .clamp(self.idle.pause_after_minutes, 60);

        self.work_hours.sanitize();
        self.pre_break_warning_seconds = self.pre_break_warning_seconds.min(60);
        if !self.sound_volume.is_finite() {
            self.sound_volume = 0.7;
        } else {
            self.sound_volume = self.sound_volume.clamp(0.0, 1.0);
        }

        self.snooze_minutes = self.snooze_minutes.clamp(1, 30);
        self.water_goal_glasses = self.water_goal_glasses.clamp(1, 24);

        self.custom_reminders.truncate(12);
        let mut seen_ids = HashSet::new();
        let mut next_fallback_idx = 1usize;
        for item in &mut self.custom_reminders {
            let trimmed_id = item.id.trim().to_string();
            let mut candidate = if trimmed_id.is_empty() {
                format!("custom-{}", next_fallback_idx)
            } else {
                trimmed_id
            };
            while !seen_ids.insert(candidate.clone()) {
                next_fallback_idx += 1;
                candidate = format!("custom-{}", next_fallback_idx);
            }
            item.id = candidate;
            next_fallback_idx += 1;

            let trimmed_title = item.title.trim();
            item.title = if trimmed_title.is_empty() {
                "Custom Break".to_string()
            } else {
                trimmed_title.to_string()
            };
            item.tip = item.tip.trim().to_string();
            let trimmed_icon = item.icon.trim();
            item.icon = if trimmed_icon.is_empty() {
                default_custom_icon()
            } else {
                trimmed_icon.to_string()
            };
            item.interval_minutes = item.interval_minutes.clamp(1, 240);
            item.break_seconds = item.break_seconds.clamp(5, 900);
        }
    }

    pub fn reminder_config(&self, kind: ReminderKind) -> Option<&ReminderConfig> {
        match kind {
            ReminderKind::Blink => Some(&self.blink),
            ReminderKind::Posture => Some(&self.posture),
            ReminderKind::Water => Some(&self.water),
            ReminderKind::Custom => None,
        }
    }

    pub fn custom_reminder(&self, id: &str) -> Option<&CustomReminderConfig> {
        self.custom_reminders.iter().find(|r| r.id == id)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveBreak {
    pub kind: ReminderKind,
    #[serde(default)]
    pub custom_id: Option<String>,
    #[serde(default)]
    pub icon: Option<String>,
    pub popup_style: PopupStyle,
    pub sound_enabled: bool,
    pub remaining_seconds: u32,
    pub total_seconds: u32,
    #[serde(default)]
    pub awaiting_ack: bool,
    pub title: String,
    pub subtitle: String,
    pub tip: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DndState {
    pub active: bool,
    pub remaining_seconds: u32,
    pub requested_minutes: u32,
    pub applied_minutes: u32,
    pub was_clamped: bool,
    pub budget_exhausted: bool,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyStats {
    pub date: String,
    pub blinks_completed: u32,
    pub posture_completed: u32,
    pub water_glasses: u32,
    #[serde(default)]
    pub custom_completed: u32,
    pub reminders_skipped: u32,
    pub dnd_seconds_used_today: u32,
}

impl DailyStats {
    pub fn new(date: String) -> Self {
        Self {
            date,
            blinks_completed: 0,
            posture_completed: 0,
            water_glasses: 0,
            custom_completed: 0,
            reminders_skipped: 0,
            dnd_seconds_used_today: 0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CountdownSet {
    pub blink_seconds: u32,
    pub posture_seconds: u32,
    pub water_seconds: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IdleState {
    pub is_idle: bool,
    pub idle_seconds: u32,
    pub just_returned_with_reset: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingWarning {
    pub kind: ReminderKind,
    #[serde(default)]
    pub custom_id: Option<String>,
    #[serde(default)]
    pub title: String,
    pub seconds_until_break: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkHoursState {
    pub outside_work_hours: bool,
    pub is_late_night: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineSnapshot {
    pub config: AppConfig,
    pub countdowns: CountdownSet,
    #[serde(default)]
    pub custom_countdowns: HashMap<String, u32>,
    #[serde(default)]
    pub custom_completed_today: HashMap<String, u32>,
    pub active_break: Option<ActiveBreak>,
    #[serde(default)]
    pub pending_warning: Option<PendingWarning>,
    pub dnd: DndState,
    #[serde(default)]
    pub idle: IdleState,
    #[serde(default)]
    pub work_hours: WorkHoursState,
    pub stats: DailyStats,
    pub dnd_just_expired: bool,
    #[serde(default)]
    pub last_saved_unix: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PopupAction {
    None,
    Show(PopupStyle),
    Hide,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum ReminderTarget {
    Blink,
    Posture,
    Water,
    Custom(String),
}

impl ReminderTarget {
    fn kind(&self) -> ReminderKind {
        match self {
            ReminderTarget::Blink => ReminderKind::Blink,
            ReminderTarget::Posture => ReminderKind::Posture,
            ReminderTarget::Water => ReminderKind::Water,
            ReminderTarget::Custom(_) => ReminderKind::Custom,
        }
    }

    fn custom_id(&self) -> Option<String> {
        match self {
            ReminderTarget::Custom(id) => Some(id.clone()),
            _ => None,
        }
    }
}

pub struct Engine {
    pub config: AppConfig,
    pub countdowns: CountdownSet,
    pub custom_countdowns: HashMap<String, u32>,
    pub custom_completed_today: HashMap<String, u32>,
    pub active_break: Option<ActiveBreak>,
    pub pending_warning: Option<PendingWarning>,
    pub dnd: DndState,
    pub idle: IdleState,
    pub work_hours: WorkHoursState,
    pub stats: DailyStats,
    pub dnd_just_expired: bool,
    idle_reset_applied: bool,
    auto_dnd_triggered: bool,
    was_fullscreen: bool,
    tip_cursor: usize,
}

impl Engine {
    pub fn new(today: String) -> Self {
        let config = AppConfig::default();
        let countdowns = CountdownSet {
            blink_seconds: config.blink.interval_minutes * 60,
            posture_seconds: config.posture.interval_minutes * 60,
            water_seconds: config.water.interval_minutes * 60,
        };
        Self {
            config,
            countdowns,
            custom_countdowns: HashMap::new(),
            custom_completed_today: HashMap::new(),
            active_break: None,
            pending_warning: None,
            dnd: DndState::default(),
            idle: IdleState::default(),
            work_hours: WorkHoursState::default(),
            stats: DailyStats::new(today),
            dnd_just_expired: false,
            idle_reset_applied: false,
            auto_dnd_triggered: false,
            was_fullscreen: false,
            tip_cursor: 0,
        }
    }

    pub fn from_persisted(mut snapshot: EngineSnapshot, today: &str, now_unix: i64) -> Self {
        snapshot.config.sanitize();
        let mut engine = Self {
            config: snapshot.config,
            countdowns: snapshot.countdowns,
            custom_countdowns: snapshot.custom_countdowns,
            custom_completed_today: snapshot.custom_completed_today,
            active_break: None, // Never boot straight into a stale popup
            pending_warning: None,
            dnd: snapshot.dnd,
            idle: IdleState::default(),
            work_hours: WorkHoursState::default(),
            stats: snapshot.stats,
            dnd_just_expired: false,
            idle_reset_applied: false,
            auto_dnd_triggered: false,
            was_fullscreen: false,
            tip_cursor: 0,
        };
        engine.roll_day_if_needed(today);
        engine.clamp_countdowns_to_config();

        // Advance active DND by elapsed wall-clock time so DND expiry cannot be bypassed.
        if engine.dnd.active && snapshot.last_saved_unix > 0 && now_unix > snapshot.last_saved_unix {
            let elapsed = (now_unix - snapshot.last_saved_unix).min(u32::MAX as i64) as u32;
            if elapsed >= engine.dnd.remaining_seconds {
                engine.dnd.active = false;
                engine.dnd.remaining_seconds = 0;
            } else {
                engine.dnd.remaining_seconds -= elapsed;
            }
        }

        engine
    }

    pub fn snapshot(&self, now_unix: i64) -> EngineSnapshot {
        EngineSnapshot {
            config: self.config.clone(),
            countdowns: self.countdowns.clone(),
            custom_countdowns: self.custom_countdowns.clone(),
            custom_completed_today: self.custom_completed_today.clone(),
            active_break: self.active_break.clone(),
            pending_warning: self.pending_warning.clone(),
            dnd: self.dnd.clone(),
            idle: self.idle.clone(),
            work_hours: self.work_hours.clone(),
            stats: self.stats.clone(),
            dnd_just_expired: self.dnd_just_expired,
            last_saved_unix: now_unix,
        }
    }

    pub fn roll_day_if_needed(&mut self, today: &str) {
        if self.stats.date != today {
            self.stats = DailyStats::new(today.to_string());
            self.custom_completed_today.clear();
        }
    }

    fn clamp_countdowns_to_config(&mut self) {
        self.countdowns.blink_seconds = self
            .countdowns
            .blink_seconds
            .min(self.config.blink.interval_minutes * 60)
            .max(1);
        self.countdowns.posture_seconds = self
            .countdowns
            .posture_seconds
            .min(self.config.posture.interval_minutes * 60)
            .max(1);
        self.countdowns.water_seconds = self
            .countdowns
            .water_seconds
            .min(self.config.water.interval_minutes * 60)
            .max(1);

        let valid_ids: HashSet<&str> = self
            .config
            .custom_reminders
            .iter()
            .map(|r| r.id.as_str())
            .collect();
        self.custom_countdowns
            .retain(|id, _| valid_ids.contains(id.as_str()));
        for custom in &self.config.custom_reminders {
            let max_secs = custom.interval_minutes * 60;
            let entry = self
                .custom_countdowns
                .entry(custom.id.clone())
                .or_insert(max_secs);
            *entry = (*entry).min(max_secs).max(1);
        }
    }

    pub fn update_config(&mut self, mut new_config: AppConfig) {
        new_config.sanitize();
        let old_blink = self.config.blink.interval_minutes * 60;
        let old_posture = self.config.posture.interval_minutes * 60;
        let old_water = self.config.water.interval_minutes * 60;

        let new_blink = new_config.blink.interval_minutes * 60;
        let new_posture = new_config.posture.interval_minutes * 60;
        let new_water = new_config.water.interval_minutes * 60;

        if old_blink != new_blink {
            self.countdowns.blink_seconds = new_blink;
            if self
                .pending_warning
                .as_ref()
                .is_some_and(|w| w.kind == ReminderKind::Blink)
            {
                self.pending_warning = None;
            }
        }
        if old_posture != new_posture {
            self.countdowns.posture_seconds = new_posture;
            if self
                .pending_warning
                .as_ref()
                .is_some_and(|w| w.kind == ReminderKind::Posture)
            {
                self.pending_warning = None;
            }
        }
        if old_water != new_water {
            self.countdowns.water_seconds = new_water;
            if self
                .pending_warning
                .as_ref()
                .is_some_and(|w| w.kind == ReminderKind::Water)
            {
                self.pending_warning = None;
            }
        }

        let old_custom_intervals: HashMap<String, u32> = self
            .config
            .custom_reminders
            .iter()
            .map(|r| (r.id.clone(), r.interval_minutes * 60))
            .collect();
        let new_custom_ids: HashSet<String> = new_config
            .custom_reminders
            .iter()
            .map(|r| r.id.clone())
            .collect();

        self.custom_countdowns
            .retain(|id, _| new_custom_ids.contains(id));
        self.custom_completed_today
            .retain(|id, _| new_custom_ids.contains(id));

        if self.pending_warning.as_ref().is_some_and(|w| {
            w.kind == ReminderKind::Custom
                && w.custom_id
                    .as_ref()
                    .is_none_or(|id| !new_custom_ids.contains(id))
        }) {
            self.pending_warning = None;
        }

        for custom in &new_config.custom_reminders {
            let new_secs = custom.interval_minutes * 60;
            match old_custom_intervals.get(&custom.id) {
                Some(&old_secs) if old_secs == new_secs => {
                    self.custom_countdowns
                        .entry(custom.id.clone())
                        .or_insert(new_secs);
                }
                _ => {
                    self.custom_countdowns.insert(custom.id.clone(), new_secs);
                    if self.pending_warning.as_ref().is_some_and(|w| {
                        w.kind == ReminderKind::Custom
                            && w.custom_id.as_deref() == Some(custom.id.as_str())
                    }) {
                        self.pending_warning = None;
                    }
                }
            }
        }

        // If DND is active and max cap was lowered, enforce the lower cap immediately.
        if self.dnd.active {
            let max_sec = new_config.dnd.max_duration_minutes * 60;
            if self.dnd.remaining_seconds > max_sec {
                self.dnd.remaining_seconds = max_sec;
                self.dnd.applied_minutes = new_config.dnd.max_duration_minutes;
                self.dnd.was_clamped = true;
            }
        }

        self.config = new_config;
    }

    pub fn start_dnd(&mut self, requested_minutes: u32, reason: Option<String>) -> (DndState, PopupAction) {
        let req = requested_minutes.max(1);
        let session_cap_min = self.config.dnd.max_duration_minutes;

        let mut allowed_seconds = req.min(session_cap_min) * 60;
        let mut was_clamped = req > session_cap_min;
        let mut budget_exhausted = false;

        if self.config.dnd.daily_dnd_budget_minutes > 0 {
            let daily_cap_sec = self.config.dnd.daily_dnd_budget_minutes * 60;
            let remaining_budget = daily_cap_sec.saturating_sub(self.stats.dnd_seconds_used_today);
            if remaining_budget == 0 {
                budget_exhausted = true;
                allowed_seconds = 0;
            } else if allowed_seconds > remaining_budget {
                allowed_seconds = remaining_budget;
                was_clamped = true;
            }
        }

        if budget_exhausted {
            self.dnd = DndState {
                active: false,
                remaining_seconds: 0,
                requested_minutes: req,
                applied_minutes: 0,
                was_clamped: true,
                budget_exhausted: true,
                reason,
            };
            return (self.dnd.clone(), PopupAction::None);
        }

        self.auto_dnd_triggered = false;
        self.dnd_just_expired = false;
        self.dnd = DndState {
            active: true,
            remaining_seconds: allowed_seconds,
            requested_minutes: req,
            applied_minutes: (allowed_seconds + 59) / 60,
            was_clamped,
            budget_exhausted: false,
            reason,
        };

        // Dismiss active popup or pending warning cleanly if user enters DND.
        let popup_action = if let Some(active) = self.active_break.take() {
            self.pending_warning = None;
            let target = Self::target_from_active(&active);
            if self.config.dnd.catch_up_after_dnd {
                self.set_target_countdown(&target, 0);
            } else {
                self.reset_target_countdown(&target);
            }
            PopupAction::Hide
        } else if let Some(warning) = self.pending_warning.take() {
            let target = Self::target_from_warning(&warning);
            if self.config.dnd.catch_up_after_dnd {
                self.set_target_countdown(&target, 0);
            } else {
                self.reset_target_countdown(&target);
            }
            PopupAction::Hide
        } else {
            PopupAction::None
        };

        (self.dnd.clone(), popup_action)
    }

    pub fn stop_dnd(&mut self) -> PopupAction {
        self.auto_dnd_triggered = false;
        if !self.dnd.active {
            return PopupAction::None;
        }
        self.dnd.active = false;
        self.dnd.remaining_seconds = 0;
        self.handle_dnd_expiry()
    }

    fn handle_dnd_expiry(&mut self) -> PopupAction {
        let targets = self.all_targets_dnd_order();
        if self.config.dnd.catch_up_after_dnd {
            // Stagger any overdue reminders so multiple popups never collide on expiry.
            let mut stagger_sec = 3u32;
            for target in targets {
                if self.is_target_enabled(&target) && self.get_target_countdown(&target) == 0 {
                    self.set_target_countdown(&target, stagger_sec);
                    stagger_sec += 45;
                }
            }
        } else {
            for target in targets {
                if self.get_target_countdown(&target) == 0 {
                    self.reset_target_countdown(&target);
                }
            }
        }
        PopupAction::None
    }

    #[allow(dead_code)]
    pub fn tick_one_second(&mut self, today: &str) -> PopupAction {
        self.tick_one_second_with_context(today, 0, 12, 0, false)
    }

    #[allow(dead_code)]
    pub fn tick_one_second_with_idle(&mut self, today: &str, idle_seconds: u32) -> PopupAction {
        self.tick_one_second_with_context(today, idle_seconds, 12, 0, false)
    }

    pub fn tick_one_second_with_context(
        &mut self,
        today: &str,
        idle_seconds: u32,
        local_hour: u32,
        local_minute: u32,
        is_fullscreen: bool,
    ) -> PopupAction {
        self.roll_day_if_needed(today);
        self.dnd_just_expired = false;
        self.idle.just_returned_with_reset = false;

        let outside_work_hours = !self
            .config
            .work_hours
            .is_within_work_hours(local_hour, local_minute);
        let is_late_night = self.config.work_hours.is_late_night(local_hour);
        self.work_hours = WorkHoursState {
            outside_work_hours,
            is_late_night,
        };

        if self.config.paused {
            self.idle.is_idle = false;
            self.idle.idle_seconds = 0;
            self.idle_reset_applied = false;
            self.was_fullscreen = is_fullscreen && self.config.dnd.auto_dnd_fullscreen;
            return PopupAction::None;
        }

        if outside_work_hours {
            self.idle.is_idle = false;
            self.idle.idle_seconds = 0;
            self.idle_reset_applied = false;

            if self.dnd.active {
                self.tick_dnd_one_second();
            }

            if let Some(warning) = self.pending_warning.take() {
                let target = Self::target_from_warning(&warning);
                self.reset_target_countdown(&target);
                return PopupAction::Hide;
            }

            if self.active_break.is_none() {
                return PopupAction::None;
            }
        }

        if self.config.idle.enabled {
            let pause_threshold = self.config.idle.pause_after_minutes * 60;
            let reset_threshold = self.config.idle.reset_after_minutes * 60;

            if idle_seconds >= pause_threshold {
                self.idle.is_idle = true;
                self.idle.idle_seconds = idle_seconds;

                // DND still counts down while away so DND caps remain accurate.
                if self.dnd.active {
                    self.tick_dnd_one_second();
                }

                if idle_seconds >= reset_threshold && !self.idle_reset_applied {
                    self.idle_reset_applied = true;
                    self.reset_target_countdown(&ReminderTarget::Blink);
                    self.reset_target_countdown(&ReminderTarget::Posture);
                    if let Some(warning) = &self.pending_warning {
                        if matches!(warning.kind, ReminderKind::Blink | ReminderKind::Posture) {
                            self.pending_warning = None;
                            return PopupAction::Hide;
                        }
                    }
                    if let Some(active) = &self.active_break {
                        if matches!(active.kind, ReminderKind::Blink | ReminderKind::Posture) {
                            self.active_break = None;
                            return PopupAction::Hide;
                        }
                    }
                }

                return PopupAction::None;
            } else if self.idle.is_idle {
                self.idle.is_idle = false;
                self.idle.idle_seconds = 0;
                if self.idle_reset_applied {
                    self.idle.just_returned_with_reset = true;
                    self.idle_reset_applied = false;
                }
            }
        } else {
            self.idle.is_idle = false;
            self.idle.idle_seconds = 0;
            self.idle_reset_applied = false;
        }

        // Smart Auto-DND when fullscreen/presenting (strictly capped <= max_duration_minutes).
        if self.config.dnd.auto_dnd_fullscreen && !outside_work_hours {
            if is_fullscreen && !self.was_fullscreen && !self.dnd.active {
                let auto_minutes = 15.min(self.config.dnd.max_duration_minutes).max(1);
                let (dnd_state, act) = self.start_dnd(
                    auto_minutes,
                    Some("Auto-DND (Fullscreen / Presentation)".to_string()),
                );
                if dnd_state.active {
                    self.auto_dnd_triggered = true;
                }
                self.was_fullscreen = true;
                if act != PopupAction::None {
                    return act;
                }
            } else if !is_fullscreen && self.was_fullscreen {
                self.was_fullscreen = false;
                if self.auto_dnd_triggered && self.dnd.active {
                    self.auto_dnd_triggered = false;
                    let _ = self.stop_dnd();
                }
            } else {
                self.was_fullscreen = is_fullscreen;
            }
        } else {
            self.was_fullscreen = false;
        }

        // 1. Tick active break countdown if a popup is currently displayed.
        if let Some(active) = &mut self.active_break {
            if active.remaining_seconds > 1 {
                active.remaining_seconds -= 1;
                return PopupAction::None;
            } else if active.remaining_seconds == 1 {
                active.remaining_seconds = 0;
                if self.config.require_ack {
                    active.awaiting_ack = true;
                    return PopupAction::None;
                } else {
                    let finished = self.active_break.take().unwrap();
                    let target = Self::target_from_active(&finished);
                    self.record_target_completion(&target);
                    self.reset_target_countdown(&target);
                    return PopupAction::Hide;
                }
            } else {
                if !self.config.require_ack {
                    let finished = self.active_break.take().unwrap();
                    let target = Self::target_from_active(&finished);
                    self.record_target_completion(&target);
                    self.reset_target_countdown(&target);
                    return PopupAction::Hide;
                }
                return PopupAction::None;
            }
        }

        let targets = self.all_targets_tick_order();

        // 2. Tick DND countdown if active.
        if self.dnd.active {
            // Tick background timers down toward 0 (overdue) without popping up during DND.
            for target in &targets {
                if self.is_target_enabled(target) {
                    let current = self.get_target_countdown(target);
                    if current > 0 {
                        self.set_target_countdown(target, current - 1);
                    }
                }
            }

            if self.tick_dnd_one_second() {
                self.handle_dnd_expiry();
            }

            return PopupAction::None;
        }

        // 3. Tick active pre-break warning if displayed in the corner.
        if let Some(mut warning) = self.pending_warning.take() {
            let warn_target = Self::target_from_warning(&warning);
            for target in &targets {
                if *target == warn_target || !self.is_target_enabled(target) {
                    continue;
                }
                let current = self.get_target_countdown(target);
                if current > 1 {
                    self.set_target_countdown(target, current - 1);
                } else {
                    self.set_target_countdown(target, 45);
                }
            }

            if warning.seconds_until_break > 1 {
                warning.seconds_until_break -= 1;
                self.set_target_countdown(&warn_target, warning.seconds_until_break);
                self.pending_warning = Some(warning);
                return PopupAction::None;
            } else {
                self.set_target_countdown(&warn_target, 0);
                if let Some(style) = self.open_target_break(&warn_target) {
                    return PopupAction::Show(style);
                }
                return PopupAction::None;
            }
        }

        // 4. Normal mode: tick enabled reminders and trigger at most one break or pre-break warning.
        let warn_secs = self.config.pre_break_warning_seconds;
        let mut triggered: Option<ReminderTarget> = None;
        let mut new_warning: Option<PendingWarning> = None;

        for target in targets {
            if !self.is_target_enabled(&target) {
                continue;
            }
            let current = self.get_target_countdown(&target);
            if current > 1 {
                let next = current - 1;
                self.set_target_countdown(&target, next);
                if warn_secs > 0
                    && next == warn_secs
                    && self.target_popup_style(&target) == PopupStyle::Overlay
                    && new_warning.is_none()
                {
                    new_warning = Some(PendingWarning {
                        kind: target.kind(),
                        custom_id: target.custom_id(),
                        title: self.target_title(&target),
                        seconds_until_break: warn_secs,
                    });
                }
            } else if triggered.is_none() {
                self.set_target_countdown(&target, 0);
                triggered = Some(target);
            } else {
                // Stagger collision by 45 seconds so two popups don't collide.
                self.set_target_countdown(&target, 45);
            }
        }

        if let Some(target) = triggered {
            if let Some(style) = self.open_target_break(&target) {
                return PopupAction::Show(style);
            }
        }

        if let Some(warning) = new_warning {
            self.pending_warning = Some(warning);
            return PopupAction::Show(PopupStyle::Corner);
        }

        PopupAction::None
    }

    fn tick_dnd_one_second(&mut self) -> bool {
        self.stats.dnd_seconds_used_today = self.stats.dnd_seconds_used_today.saturating_add(1);
        if self.dnd.remaining_seconds > 1 {
            self.dnd.remaining_seconds -= 1;
            false
        } else {
            self.dnd.active = false;
            self.dnd.remaining_seconds = 0;
            self.dnd_just_expired = true;
            self.auto_dnd_triggered = false;
            true
        }
    }

    pub fn delay_warning(&mut self, minutes: Option<u32>) -> PopupAction {
        let delay_mins = match minutes {
            Some(m) if m > 0 => m.min(30),
            _ => 2,
        };
        if let Some(warning) = self.pending_warning.take() {
            let target = Self::target_from_warning(&warning);
            self.set_target_countdown(&target, delay_mins * 60);
            return PopupAction::Hide;
        }
        PopupAction::None
    }

    pub fn trigger_now(&mut self, kind: ReminderKind) -> PopupAction {
        match kind {
            ReminderKind::Blink => {
                self.pending_warning = None;
                self.open_target_break(&ReminderTarget::Blink)
                    .map(PopupAction::Show)
                    .unwrap_or(PopupAction::None)
            }
            ReminderKind::Posture => {
                self.pending_warning = None;
                self.open_target_break(&ReminderTarget::Posture)
                    .map(PopupAction::Show)
                    .unwrap_or(PopupAction::None)
            }
            ReminderKind::Water => {
                self.pending_warning = None;
                self.open_target_break(&ReminderTarget::Water)
                    .map(PopupAction::Show)
                    .unwrap_or(PopupAction::None)
            }
            ReminderKind::Custom => {
                if let Some(first_id) = self.config.custom_reminders.first().map(|r| r.id.clone()) {
                    self.trigger_custom_break(&first_id)
                } else {
                    PopupAction::None
                }
            }
        }
    }

    pub fn trigger_custom_break(&mut self, id: &str) -> PopupAction {
        if self.config.custom_reminder(id).is_none() {
            return PopupAction::None;
        }
        self.pending_warning = None;
        self.open_target_break(&ReminderTarget::Custom(id.to_string()))
            .map(PopupAction::Show)
            .unwrap_or(PopupAction::None)
    }

    pub fn complete_active_break(&mut self) -> PopupAction {
        if let Some(active) = self.active_break.take() {
            let target = Self::target_from_active(&active);
            self.record_target_completion(&target);
            self.reset_target_countdown(&target);
            return PopupAction::Hide;
        }
        PopupAction::None
    }

    pub fn skip_active_break(&mut self) -> PopupAction {
        if let Some(active) = self.active_break.take() {
            self.stats.reminders_skipped += 1;
            let target = Self::target_from_active(&active);
            self.reset_target_countdown(&target);
            return PopupAction::Hide;
        }
        PopupAction::None
    }

    pub fn snooze_active_break(&mut self) -> PopupAction {
        if let Some(active) = self.active_break.take() {
            let target = Self::target_from_active(&active);
            self.set_target_countdown(&target, self.config.snooze_minutes * 60);
            return PopupAction::Hide;
        }
        PopupAction::None
    }

    pub fn log_water_glass(&mut self, today: &str) {
        self.roll_day_if_needed(today);
        self.stats.water_glasses += 1;
        // Also reset water timer so you don't immediately get reminded after drinking.
        self.reset_target_countdown(&ReminderTarget::Water);
    }

    pub fn toggle_pause(&mut self) -> PopupAction {
        self.config.paused = !self.config.paused;
        if self.config.paused {
            if let Some(active) = self.active_break.take() {
                self.pending_warning = None;
                let target = Self::target_from_active(&active);
                self.reset_target_countdown(&target);
                return PopupAction::Hide;
            }
            if let Some(warning) = self.pending_warning.take() {
                let target = Self::target_from_warning(&warning);
                self.reset_target_countdown(&target);
                return PopupAction::Hide;
            }
        }
        PopupAction::None
    }

    fn all_targets_tick_order(&self) -> Vec<ReminderTarget> {
        let mut targets = vec![
            ReminderTarget::Posture,
            ReminderTarget::Blink,
            ReminderTarget::Water,
        ];
        for custom in &self.config.custom_reminders {
            targets.push(ReminderTarget::Custom(custom.id.clone()));
        }
        targets
    }

    fn all_targets_dnd_order(&self) -> Vec<ReminderTarget> {
        let mut targets = vec![
            ReminderTarget::Blink,
            ReminderTarget::Posture,
            ReminderTarget::Water,
        ];
        for custom in &self.config.custom_reminders {
            targets.push(ReminderTarget::Custom(custom.id.clone()));
        }
        targets
    }

    fn target_from_active(active: &ActiveBreak) -> ReminderTarget {
        match active.kind {
            ReminderKind::Blink => ReminderTarget::Blink,
            ReminderKind::Posture => ReminderTarget::Posture,
            ReminderKind::Water => ReminderTarget::Water,
            ReminderKind::Custom => {
                ReminderTarget::Custom(active.custom_id.clone().unwrap_or_default())
            }
        }
    }

    fn target_from_warning(warning: &PendingWarning) -> ReminderTarget {
        match warning.kind {
            ReminderKind::Blink => ReminderTarget::Blink,
            ReminderKind::Posture => ReminderTarget::Posture,
            ReminderKind::Water => ReminderTarget::Water,
            ReminderKind::Custom => {
                ReminderTarget::Custom(warning.custom_id.clone().unwrap_or_default())
            }
        }
    }

    fn is_target_enabled(&self, target: &ReminderTarget) -> bool {
        match target {
            ReminderTarget::Blink => self.config.blink.enabled,
            ReminderTarget::Posture => self.config.posture.enabled,
            ReminderTarget::Water => self.config.water.enabled,
            ReminderTarget::Custom(id) => self
                .config
                .custom_reminder(id)
                .is_some_and(|c| c.enabled),
        }
    }

    fn target_popup_style(&self, target: &ReminderTarget) -> PopupStyle {
        match target {
            ReminderTarget::Blink => self.config.blink.popup_style,
            ReminderTarget::Posture => self.config.posture.popup_style,
            ReminderTarget::Water => self.config.water.popup_style,
            ReminderTarget::Custom(id) => self
                .config
                .custom_reminder(id)
                .map(|c| c.popup_style)
                .unwrap_or(PopupStyle::Overlay),
        }
    }

    fn target_interval_seconds(&self, target: &ReminderTarget) -> Option<u32> {
        match target {
            ReminderTarget::Blink => Some(self.config.blink.interval_minutes * 60),
            ReminderTarget::Posture => Some(self.config.posture.interval_minutes * 60),
            ReminderTarget::Water => Some(self.config.water.interval_minutes * 60),
            ReminderTarget::Custom(id) => self
                .config
                .custom_reminder(id)
                .map(|c| c.interval_minutes * 60),
        }
    }

    fn target_title(&self, target: &ReminderTarget) -> String {
        match target {
            ReminderTarget::Blink => "Eye Break".to_string(),
            ReminderTarget::Posture => "Posture Break".to_string(),
            ReminderTarget::Water => "Hydration Break".to_string(),
            ReminderTarget::Custom(id) => self
                .config
                .custom_reminder(id)
                .map(|c| c.title.clone())
                .unwrap_or_else(|| "Custom Break".to_string()),
        }
    }

    fn open_target_break(&mut self, target: &ReminderTarget) -> Option<PopupStyle> {
        match target {
            ReminderTarget::Blink | ReminderTarget::Posture | ReminderTarget::Water => {
                let kind = target.kind();
                let cfg = self.config.reminder_config(kind)?.clone();
                let (title, subtitle, tip) = self.build_prompt(kind);
                self.active_break = Some(ActiveBreak {
                    kind,
                    custom_id: None,
                    icon: None,
                    popup_style: cfg.popup_style,
                    sound_enabled: cfg.sound_enabled,
                    remaining_seconds: cfg.break_seconds,
                    total_seconds: cfg.break_seconds,
                    awaiting_ack: false,
                    title,
                    subtitle,
                    tip,
                });
                Some(cfg.popup_style)
            }
            ReminderTarget::Custom(id) => {
                let cfg = self.config.custom_reminder(id)?.clone();
                let tip = if cfg.tip.trim().is_empty() {
                    "Take a mindful moment for your custom break.".to_string()
                } else {
                    cfg.tip.clone()
                };
                self.active_break = Some(ActiveBreak {
                    kind: ReminderKind::Custom,
                    custom_id: Some(cfg.id.clone()),
                    icon: Some(cfg.icon.clone()),
                    popup_style: cfg.popup_style,
                    sound_enabled: cfg.sound_enabled,
                    remaining_seconds: cfg.break_seconds,
                    total_seconds: cfg.break_seconds,
                    awaiting_ack: false,
                    title: cfg.title,
                    subtitle: "Custom Reminder".to_string(),
                    tip,
                });
                Some(cfg.popup_style)
            }
        }
    }

    fn build_prompt(&mut self, kind: ReminderKind) -> (String, String, String) {
        self.tip_cursor = self.tip_cursor.wrapping_add(1);
        match kind {
            ReminderKind::Blink => {
                let tips = [
                    "Blink slowly 10 times to refresh your tear film, then look 20 ft away.",
                    "Rest your gaze on something distant across the room and breathe softly.",
                    "Close your eyelids gently for 10 seconds without squinting.",
                ];
                (
                    "Blink & Rest Your Eyes".to_string(),
                    "20-20-20 dry-eye relief".to_string(),
                    tips[self.tip_cursor % tips.len()].to_string(),
                )
            }
            ReminderKind::Posture => {
                let tips = [
                    "Stand up, roll your shoulders back 10 times, and gently arch your lower back.",
                    "Stand tall, tuck your chin slightly, and take 20 slow steps away from your desk.",
                    "Stand and reach both arms overhead for 15 seconds to decompress your spine.",
                ];
                (
                    "Stand Up & Stretch Your Back".to_string(),
                    "Posture & spinal reset".to_string(),
                    tips[self.tip_cursor % tips.len()].to_string(),
                )
            }
            ReminderKind::Water => {
                let tips = [
                    "Take a few slow sips of water — hydration also protects your eyes and spinal discs.",
                    "Drink half a glass of water now and relax your jaw and shoulders.",
                ];
                (
                    "Hydration Break".to_string(),
                    "Time to drink water".to_string(),
                    tips[self.tip_cursor % tips.len()].to_string(),
                )
            }
            ReminderKind::Custom => (
                "Custom Break".to_string(),
                "Custom Reminder".to_string(),
                "Take a mindful moment for your custom break.".to_string(),
            ),
        }
    }

    fn record_target_completion(&mut self, target: &ReminderTarget) {
        match target {
            ReminderTarget::Blink => self.stats.blinks_completed += 1,
            ReminderTarget::Posture => self.stats.posture_completed += 1,
            ReminderTarget::Water => self.stats.water_glasses += 1,
            ReminderTarget::Custom(id) => {
                self.stats.custom_completed += 1;
                if !id.is_empty() {
                    *self.custom_completed_today.entry(id.clone()).or_insert(0) += 1;
                }
            }
        }
    }

    fn get_target_countdown(&self, target: &ReminderTarget) -> u32 {
        match target {
            ReminderTarget::Blink => self.countdowns.blink_seconds,
            ReminderTarget::Posture => self.countdowns.posture_seconds,
            ReminderTarget::Water => self.countdowns.water_seconds,
            ReminderTarget::Custom(id) => self.custom_countdowns.get(id).copied().unwrap_or(0),
        }
    }

    fn set_target_countdown(&mut self, target: &ReminderTarget, seconds: u32) {
        match target {
            ReminderTarget::Blink => self.countdowns.blink_seconds = seconds,
            ReminderTarget::Posture => self.countdowns.posture_seconds = seconds,
            ReminderTarget::Water => self.countdowns.water_seconds = seconds,
            ReminderTarget::Custom(id) => {
                if self.config.custom_reminder(id).is_some() {
                    self.custom_countdowns.insert(id.clone(), seconds);
                }
            }
        }
    }

    fn reset_target_countdown(&mut self, target: &ReminderTarget) {
        if let Some(secs) = self.target_interval_seconds(target) {
            self.set_target_countdown(target, secs);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dnd_clamps_to_max_duration_cap() {
        let mut engine = Engine::new("2026-12-02".to_string());
        engine.config.dnd.max_duration_minutes = 45;

        let (dnd, _) = engine.start_dnd(120, Some("Deep focus".to_string()));
        assert!(dnd.active);
        assert!(dnd.was_clamped);
        assert_eq!(dnd.applied_minutes, 45);
        assert_eq!(dnd.remaining_seconds, 45 * 60);
    }

    #[test]
    fn dnd_auto_expires_and_staggers_overdue_reminders() {
        let mut engine = Engine::new("2026-12-02".to_string());
        engine.countdowns.blink_seconds = 5;
        engine.countdowns.posture_seconds = 8;
        engine.countdowns.water_seconds = 100;

        engine.start_dnd(1, None);
        // Force short DND remaining for test
        engine.dnd.remaining_seconds = 10;

        for _ in 0..10 {
            let action = engine.tick_one_second("2026-12-02");
            assert_eq!(action, PopupAction::None);
        }

        assert!(!engine.dnd.active);
        assert!(engine.dnd_just_expired);
        // Blink & Posture became overdue during DND and should now be staggered (3s and 48s)
        assert_eq!(engine.countdowns.blink_seconds, 3);
        assert_eq!(engine.countdowns.posture_seconds, 48);
        assert_eq!(engine.countdowns.water_seconds, 90);
    }

    #[test]
    fn dnd_respects_daily_budget_exhaustion() {
        let mut engine = Engine::new("2026-12-02".to_string());
        engine.config.dnd.max_duration_minutes = 60;
        engine.config.dnd.daily_dnd_budget_minutes = 60;
        engine.stats.dnd_seconds_used_today = 60 * 60;

        let (dnd, _) = engine.start_dnd(15, None);
        assert!(!dnd.active);
        assert!(dnd.budget_exhausted);
    }

    #[test]
    fn simultaneous_timers_stagger_instead_of_colliding() {
        let mut engine = Engine::new("2026-12-02".to_string());
        engine.countdowns.blink_seconds = 1;
        engine.countdowns.posture_seconds = 1;
        engine.countdowns.water_seconds = 1;

        let action = engine.tick_one_second("2026-12-02");
        assert!(matches!(action, PopupAction::Show(_)));
        assert_eq!(engine.active_break.as_ref().unwrap().kind, ReminderKind::Posture);
        assert_eq!(engine.countdowns.blink_seconds, 45);
        assert_eq!(engine.countdowns.water_seconds, 45);
    }

    #[test]
    fn daily_stats_reset_on_new_date() {
        let mut engine = Engine::new("2026-12-02".to_string());
        engine.log_water_glass("2026-12-02");
        assert_eq!(engine.stats.water_glasses, 1);

        engine.tick_one_second("2026-12-03");
        assert_eq!(engine.stats.date, "2026-12-03");
        assert_eq!(engine.stats.water_glasses, 0);
        assert_eq!(engine.stats.dnd_seconds_used_today, 0);
    }

    #[test]
    fn persisted_countdowns_resume_across_restarts() {
        let mut engine = Engine::new("2026-12-02".to_string());
        engine.countdowns.blink_seconds = 412;
        engine.countdowns.posture_seconds = 1900;
        engine.countdowns.water_seconds = 850;
        engine.start_dnd(10, None);

        let saved = engine.snapshot(1000);
        // Reopen 120 seconds later on the same day
        let restored = Engine::from_persisted(saved, "2026-12-02", 1120);
        assert_eq!(restored.countdowns.blink_seconds, 412);
        assert_eq!(restored.countdowns.posture_seconds, 1900);
        assert_eq!(restored.countdowns.water_seconds, 850);
        assert!(restored.dnd.active);
        assert_eq!(restored.dnd.remaining_seconds, 600 - 120);
    }

    #[test]
    fn popup_waits_for_ack_by_default_and_does_not_auto_reset() {
        let mut engine = Engine::new("2026-12-02".to_string());
        engine.config.blink.break_seconds = 5;
        engine.countdowns.blink_seconds = 1;

        let action = engine.tick_one_second("2026-12-02");
        assert!(matches!(action, PopupAction::Show(_)));

        // Tick through all 5 break seconds plus extra idle seconds
        for _ in 0..10 {
            let act = engine.tick_one_second("2026-12-02");
            assert_eq!(act, PopupAction::None);
        }

        let active = engine.active_break.as_ref().expect("popup must stay open");
        assert!(active.awaiting_ack);
        assert_eq!(active.remaining_seconds, 0);
        assert_eq!(engine.stats.blinks_completed, 0);

        // Only after user confirms Done does it close, record, and reset the timer
        let close_action = engine.complete_active_break();
        assert_eq!(close_action, PopupAction::Hide);
        assert!(engine.active_break.is_none());
        assert_eq!(engine.stats.blinks_completed, 1);
        assert_eq!(engine.countdowns.blink_seconds, 20 * 60);
    }

    #[test]
    fn popup_auto_closes_when_require_ack_disabled() {
        let mut engine = Engine::new("2026-12-02".to_string());
        engine.config.require_ack = false;
        engine.config.blink.break_seconds = 5;
        engine.countdowns.blink_seconds = 1;

        assert!(matches!(
            engine.tick_one_second("2026-12-02"),
            PopupAction::Show(_)
        ));
        for _ in 0..4 {
            assert_eq!(engine.tick_one_second("2026-12-02"), PopupAction::None);
        }
        assert_eq!(engine.tick_one_second("2026-12-02"), PopupAction::Hide);
        assert!(engine.active_break.is_none());
        assert_eq!(engine.stats.blinks_completed, 1);
    }

    #[test]
    fn idle_pauses_timers_and_resets_eye_and_back_after_threshold() {
        let mut engine = Engine::new("2026-12-02".to_string());
        engine.config.idle.enabled = true;
        engine.config.idle.pause_after_minutes = 3;
        engine.config.idle.reset_after_minutes = 5;

        engine.countdowns.blink_seconds = 100;
        engine.countdowns.posture_seconds = 200;
        engine.countdowns.water_seconds = 300;
        engine.start_dnd(1, None);

        // Idle for 3 minutes: timers pause, DND still ticks
        let act = engine.tick_one_second_with_idle("2026-12-02", 180);
        assert_eq!(act, PopupAction::None);
        assert!(engine.idle.is_idle);
        assert_eq!(engine.countdowns.blink_seconds, 100);
        assert_eq!(engine.countdowns.posture_seconds, 200);
        assert_eq!(engine.countdowns.water_seconds, 300);
        assert_eq!(engine.dnd.remaining_seconds, 59);

        // Idle for 5 minutes: blink and posture reset, water stays paused
        engine.tick_one_second_with_idle("2026-12-02", 300);
        assert_eq!(engine.countdowns.blink_seconds, 20 * 60);
        assert_eq!(engine.countdowns.posture_seconds, 45 * 60);
        assert_eq!(engine.countdowns.water_seconds, 300);

        // User returns: idle clears and just_returned_with_reset fires
        engine.tick_one_second_with_idle("2026-12-02", 0);
        assert!(!engine.idle.is_idle);
        assert!(engine.idle.just_returned_with_reset);
    }

    #[test]
    fn pre_break_warning_triggers_corner_before_overlay_and_supports_delay() {
        let mut engine = Engine::new("2026-12-02".to_string());
        engine.config.pre_break_warning_seconds = 10;
        engine.countdowns.blink_seconds = 11;
        engine.countdowns.posture_seconds = 500;
        engine.countdowns.water_seconds = 500;

        // 11 -> 10 opens corner warning
        let act = engine.tick_one_second("2026-12-02");
        assert_eq!(act, PopupAction::Show(PopupStyle::Corner));
        let warn = engine.pending_warning.as_ref().expect("warning active");
        assert_eq!(warn.kind, ReminderKind::Blink);
        assert_eq!(warn.seconds_until_break, 10);
        assert!(engine.active_break.is_none());

        // Count down 3 seconds -> 7s remaining
        for _ in 0..3 {
            assert_eq!(engine.tick_one_second("2026-12-02"), PopupAction::None);
        }
        assert_eq!(engine.pending_warning.as_ref().unwrap().seconds_until_break, 7);

        // Delay warning defaults to 2 minutes (120s)
        let delay_act = engine.delay_warning(None);
        assert_eq!(delay_act, PopupAction::Hide);
        assert!(engine.pending_warning.is_none());
        assert_eq!(engine.countdowns.blink_seconds, 120);

        // When warning runs all the way to 0, it switches to full Overlay break
        engine.countdowns.blink_seconds = 11;
        assert_eq!(
            engine.tick_one_second("2026-12-02"),
            PopupAction::Show(PopupStyle::Corner)
        );
        for _ in 0..9 {
            assert_eq!(engine.tick_one_second("2026-12-02"), PopupAction::None);
        }
        assert_eq!(engine.pending_warning.as_ref().unwrap().seconds_until_break, 1);

        let open_act = engine.tick_one_second("2026-12-02");
        assert_eq!(open_act, PopupAction::Show(PopupStyle::Overlay));
        assert!(engine.pending_warning.is_none());
        assert_eq!(engine.active_break.as_ref().unwrap().kind, ReminderKind::Blink);
    }

    #[test]
    fn corner_reminders_skip_pre_break_warning() {
        let mut engine = Engine::new("2026-12-02".to_string());
        engine.config.pre_break_warning_seconds = 10;
        engine.countdowns.blink_seconds = 500;
        engine.countdowns.posture_seconds = 500;
        engine.countdowns.water_seconds = 11; // Water is PopupStyle::Corner

        assert_eq!(engine.tick_one_second("2026-12-02"), PopupAction::None);
        assert!(engine.pending_warning.is_none());
        assert_eq!(engine.countdowns.water_seconds, 10);
    }

    #[test]
    fn work_hours_pause_timers_outside_schedule_and_flag_late_night() {
        let mut engine = Engine::new("2026-12-02".to_string());
        engine.config.work_hours = WorkHoursConfig {
            enabled: true,
            start_hour: 9,
            start_minute: 0,
            end_hour: 20,
            end_minute: 0,
            late_night_alert_hour: 22,
        };
        engine.countdowns.blink_seconds = 100;
        engine.countdowns.posture_seconds = 200;
        engine.countdowns.water_seconds = 300;

        // 20:30 is outside 09:00..20:00 -> timers pause quietly
        let act = engine.tick_one_second_with_context("2026-12-02", 0, 20, 30, false);
        assert_eq!(act, PopupAction::None);
        assert!(engine.work_hours.outside_work_hours);
        assert!(!engine.work_hours.is_late_night);
        assert_eq!(engine.countdowns.blink_seconds, 100);
        assert_eq!(engine.countdowns.posture_seconds, 200);
        assert_eq!(engine.countdowns.water_seconds, 300);

        // 22:15 is outside work hours and triggers late-night wind-down flag
        engine.tick_one_second_with_context("2026-12-02", 0, 22, 15, false);
        assert!(engine.work_hours.outside_work_hours);
        assert!(engine.work_hours.is_late_night);
        assert_eq!(engine.countdowns.blink_seconds, 100);

        // 10:00 is inside work hours -> timers resume
        engine.tick_one_second_with_context("2026-12-02", 0, 10, 0, false);
        assert!(!engine.work_hours.outside_work_hours);
        assert!(!engine.work_hours.is_late_night);
        assert_eq!(engine.countdowns.blink_seconds, 99);
    }

    #[test]
    fn sound_volume_and_pre_break_warning_sanitize_properly() {
        let mut cfg = AppConfig::default();
        cfg.sound_volume = 1.8;
        cfg.pre_break_warning_seconds = 120;
        cfg.sanitize();
        assert_eq!(cfg.sound_volume, 1.0);
        assert_eq!(cfg.pre_break_warning_seconds, 60);

        cfg.sound_volume = -0.4;
        cfg.sanitize();
        assert_eq!(cfg.sound_volume, 0.0);

        cfg.sound_volume = f32::NAN;
        cfg.sanitize();
        assert!((cfg.sound_volume - 0.7).abs() < f32::EPSILON);
    }

    #[test]
    fn auto_dnd_fullscreen_respects_cap_and_exits_cleanly() {
        let mut engine = Engine::new("2026-12-02".to_string());
        engine.config.dnd.max_duration_minutes = 10;
        engine.config.dnd.auto_dnd_fullscreen = true;

        // Enter fullscreen -> starts capped auto-DND (<= 10m)
        let act = engine.tick_one_second_with_context("2026-12-02", 0, 12, 0, true);
        assert_eq!(act, PopupAction::None);
        assert!(engine.dnd.active);
        assert_eq!(engine.dnd.applied_minutes, 10);
        assert!(engine.dnd.remaining_seconds <= 10 * 60);

        // Exit fullscreen -> stops auto-triggered DND
        engine.tick_one_second_with_context("2026-12-02", 0, 12, 0, false);
        assert!(!engine.dnd.active);
    }

    #[test]
    fn app_config_defaults_start_minimized_and_require_ack_to_true() {
        let cfg = AppConfig::default();
        assert!(cfg.start_minimized);
        assert!(cfg.require_ack);
    }

    fn make_custom(id: &str, title: &str, interval_min: u32, break_sec: u32, style: PopupStyle) -> CustomReminderConfig {
        CustomReminderConfig {
            id: id.to_string(),
            title: title.to_string(),
            tip: "Stretch wrists gently".to_string(),
            icon: "stretch".to_string(),
            enabled: true,
            interval_minutes: interval_min,
            break_seconds: break_sec,
            popup_style: style,
            sound_enabled: true,
        }
    }

    #[test]
    fn custom_reminder_sanitization_clamps_and_caps_at_12() {
        let mut cfg = AppConfig::default();
        for i in 0..15 {
            cfg.custom_reminders.push(CustomReminderConfig {
                id: format!("c-{}", i),
                title: if i == 0 { "   ".to_string() } else { format!("  Break {}  ", i) },
                tip: "  tip  ".to_string(),
                icon: if i == 0 { " ".to_string() } else { "heart".to_string() },
                enabled: true,
                interval_minutes: if i == 0 { 0 } else { 999 },
                break_seconds: if i == 0 { 1 } else { 5000 },
                popup_style: PopupStyle::Overlay,
                sound_enabled: true,
            });
        }
        cfg.sanitize();

        assert_eq!(cfg.custom_reminders.len(), 12);
        assert_eq!(cfg.custom_reminders[0].title, "Custom Break");
        assert_eq!(cfg.custom_reminders[0].icon, "bell");
        assert_eq!(cfg.custom_reminders[0].tip, "tip");
        assert_eq!(cfg.custom_reminders[0].interval_minutes, 1);
        assert_eq!(cfg.custom_reminders[0].break_seconds, 5);
        assert_eq!(cfg.custom_reminders[1].title, "Break 1");
        assert_eq!(cfg.custom_reminders[1].interval_minutes, 240);
        assert_eq!(cfg.custom_reminders[1].break_seconds, 900);
    }

    #[test]
    fn custom_reminder_countdown_completion_and_day_rollover() {
        let mut engine = Engine::new("2026-12-08".to_string());
        let mut cfg = engine.config.clone();
        cfg.blink.enabled = false;
        cfg.posture.enabled = false;
        cfg.water.enabled = false;
        cfg.pre_break_warning_seconds = 0;
        cfg.custom_reminders.push(make_custom("wrists", "Wrist Stretch", 15, 20, PopupStyle::Corner));
        engine.update_config(cfg);

        assert_eq!(engine.custom_countdowns.get("wrists"), Some(&(15 * 60)));

        // Fast-forward countdown to 1 second remaining
        engine.custom_countdowns.insert("wrists".to_string(), 1);
        let act = engine.tick_one_second("2026-12-08");
        assert_eq!(act, PopupAction::Show(PopupStyle::Corner));

        let active = engine.active_break.as_ref().expect("custom break active");
        assert_eq!(active.kind, ReminderKind::Custom);
        assert_eq!(active.custom_id.as_deref(), Some("wrists"));
        assert_eq!(active.icon.as_deref(), Some("stretch"));
        assert_eq!(active.title, "Wrist Stretch");

        assert_eq!(engine.complete_active_break(), PopupAction::Hide);
        assert_eq!(engine.stats.custom_completed, 1);
        assert_eq!(engine.custom_completed_today.get("wrists"), Some(&1));
        assert_eq!(engine.custom_countdowns.get("wrists"), Some(&(15 * 60)));

        // Day rollover clears daily stats and custom_completed_today
        engine.tick_one_second("2026-12-09");
        assert_eq!(engine.stats.custom_completed, 0);
        assert!(engine.custom_completed_today.is_empty());
    }

    #[test]
    fn custom_reminder_warning_delay_and_skip_snooze() {
        let mut engine = Engine::new("2026-12-08".to_string());
        let mut cfg = engine.config.clone();
        cfg.blink.enabled = false;
        cfg.posture.enabled = false;
        cfg.water.enabled = false;
        cfg.pre_break_warning_seconds = 10;
        cfg.snooze_minutes = 5;
        cfg.custom_reminders.push(make_custom("neck", "Neck Roll", 30, 15, PopupStyle::Overlay));
        engine.update_config(cfg);

        engine.custom_countdowns.insert("neck".to_string(), 11);
        let warn_act = engine.tick_one_second("2026-12-08");
        assert_eq!(warn_act, PopupAction::Show(PopupStyle::Corner));
        let warn = engine.pending_warning.as_ref().expect("custom warning active");
        assert_eq!(warn.kind, ReminderKind::Custom);
        assert_eq!(warn.custom_id.as_deref(), Some("neck"));
        assert_eq!(warn.title, "Neck Roll");
        assert_eq!(warn.seconds_until_break, 10);

        // Delay warning by 3 minutes
        assert_eq!(engine.delay_warning(Some(3)), PopupAction::Hide);
        assert!(engine.pending_warning.is_none());
        assert_eq!(engine.custom_countdowns.get("neck"), Some(&180));

        // Let warning run to 0 -> opens Overlay break
        engine.custom_countdowns.insert("neck".to_string(), 11);
        assert_eq!(engine.tick_one_second("2026-12-08"), PopupAction::Show(PopupStyle::Corner));
        for _ in 0..9 {
            assert_eq!(engine.tick_one_second("2026-12-08"), PopupAction::None);
        }
        assert_eq!(engine.tick_one_second("2026-12-08"), PopupAction::Show(PopupStyle::Overlay));
        assert_eq!(engine.active_break.as_ref().unwrap().custom_id.as_deref(), Some("neck"));

        // Snooze sets countdown to snooze_minutes * 60
        assert_eq!(engine.snooze_active_break(), PopupAction::Hide);
        assert_eq!(engine.custom_countdowns.get("neck"), Some(&(5 * 60)));

        // Trigger and skip increments reminders_skipped and resets countdown
        assert_eq!(engine.trigger_custom_break("neck"), PopupAction::Show(PopupStyle::Overlay));
        assert_eq!(engine.skip_active_break(), PopupAction::Hide);
        assert_eq!(engine.stats.reminders_skipped, 1);
        assert_eq!(engine.custom_countdowns.get("neck"), Some(&(30 * 60)));
    }

    #[test]
    fn custom_reminder_deletion_and_edit_syncs_countdowns_and_warnings() {
        let mut engine = Engine::new("2026-12-08".to_string());
        let mut cfg = engine.config.clone();
        cfg.blink.enabled = false;
        cfg.posture.enabled = false;
        cfg.water.enabled = false;
        cfg.pre_break_warning_seconds = 10;
        cfg.custom_reminders.push(make_custom("a", "Break A", 10, 15, PopupStyle::Overlay));
        cfg.custom_reminders.push(make_custom("b", "Break B", 20, 15, PopupStyle::Corner));
        engine.update_config(cfg.clone());

        // Complete "a" once and trigger warning on "a"
        assert_eq!(engine.trigger_custom_break("a"), PopupAction::Show(PopupStyle::Overlay));
        assert_eq!(engine.complete_active_break(), PopupAction::Hide);
        assert_eq!(engine.custom_completed_today.get("a"), Some(&1));

        engine.custom_countdowns.insert("a".to_string(), 11);
        engine.custom_countdowns.insert("b".to_string(), 500);
        assert_eq!(engine.tick_one_second("2026-12-08"), PopupAction::Show(PopupStyle::Corner));
        assert_eq!(engine.pending_warning.as_ref().unwrap().custom_id.as_deref(), Some("a"));

        // Edit "b" without changing interval -> countdown for "b" stays 499; delete "a" -> cleaned up
        cfg.custom_reminders.retain(|r| r.id != "a");
        cfg.custom_reminders[0].title = "Break B Renamed".to_string();
        engine.update_config(cfg);

        assert!(!engine.custom_countdowns.contains_key("a"));
        assert!(!engine.custom_completed_today.contains_key("a"));
        assert!(engine.pending_warning.is_none());
        assert_eq!(engine.custom_countdowns.get("b"), Some(&499));
        // Total daily custom_completed stat still reflects completed work today
        assert_eq!(engine.stats.custom_completed, 1);
    }

    #[test]
    fn custom_reminder_dnd_catchup_and_collision_staggering() {
        let mut engine = Engine::new("2026-12-08".to_string());
        let mut cfg = engine.config.clone();
        cfg.custom_reminders.push(make_custom("deep", "Breathe", 10, 20, PopupStyle::Corner));
        engine.update_config(cfg);

        engine.countdowns.blink_seconds = 5;
        engine.countdowns.posture_seconds = 500;
        engine.countdowns.water_seconds = 500;
        engine.custom_countdowns.insert("deep".to_string(), 4);

        engine.start_dnd(1, None);
        engine.dnd.remaining_seconds = 6;
        for _ in 0..6 {
            assert_eq!(engine.tick_one_second("2026-12-08"), PopupAction::None);
        }
        assert!(!engine.dnd.active);
        assert_eq!(engine.countdowns.blink_seconds, 3);
        assert_eq!(engine.custom_countdowns.get("deep"), Some(&48));

        // Collision staggering when built-in and custom reach 0 together
        engine.countdowns.blink_seconds = 1;
        engine.countdowns.posture_seconds = 500;
        engine.countdowns.water_seconds = 500;
        engine.custom_countdowns.insert("deep".to_string(), 1);
        let act = engine.tick_one_second("2026-12-08");
        assert_eq!(act, PopupAction::Show(PopupStyle::Overlay));
        assert_eq!(engine.active_break.as_ref().unwrap().kind, ReminderKind::Blink);
        assert_eq!(engine.custom_countdowns.get("deep"), Some(&45));
    }

    #[test]
    fn trigger_custom_break_handles_unknown_id_safely() {
        let mut engine = Engine::new("2026-12-08".to_string());
        assert_eq!(engine.trigger_custom_break("missing"), PopupAction::None);
        assert!(engine.active_break.is_none());
    }
}
