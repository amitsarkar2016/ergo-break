mod engine;
mod history;
mod idle;
mod sensors;

use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use chrono::{Local, Timelike};
use engine::{
    AppConfig, DailyStats, DndState, Engine, EngineSnapshot, PopupAction, PopupStyle, ReminderKind,
};
use history::{DailyRecord, HistoryStore};
use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, RunEvent, State, WindowEvent};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

struct AppRuntime {
    engine: Mutex<Engine>,
    history: Mutex<HistoryStore>,
    state_path: PathBuf,
    history_path: PathBuf,
}

fn today_string() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

fn now_unix() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn load_engine(state_path: &PathBuf) -> Engine {
    let today = today_string();
    let now = now_unix();
    if let Ok(raw) = fs::read_to_string(state_path) {
        if let Ok(snapshot) = serde_json::from_str::<EngineSnapshot>(&raw) {
            return Engine::from_persisted(snapshot, &today, now);
        }
    }
    Engine::new(today)
}

fn save_snapshot(state_path: &PathBuf, snapshot: &EngineSnapshot) {
    if let Some(parent) = state_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(snapshot) {
        let _ = fs::write(state_path, json);
    }
}

fn record_history_stats(runtime: &AppRuntime, stats: &DailyStats, flush_to_disk: bool) {
    let mut history = runtime.history.lock().unwrap();
    history.upsert_day(stats);
    if flush_to_disk {
        let _ = history.save(&runtime.history_path);
    }
}

fn format_short_time(seconds: u32) -> String {
    let mins = seconds / 60;
    let secs = seconds % 60;
    if mins > 0 {
        format!("{}m {:02}s", mins, secs)
    } else {
        format!("{}s", secs)
    }
}

fn update_tray_tooltip(app: &AppHandle, snapshot: &EngineSnapshot) {
    if let Some(tray) = app.tray_by_id("main-tray") {
        let text = if let Some(active) = &snapshot.active_break {
            if active.awaiting_ack {
                format!("ErgoBreak — Waiting for confirmation: {}", active.title)
            } else {
                format!(
                    "ErgoBreak — Break in progress ({} left)",
                    format_short_time(active.remaining_seconds)
                )
            }
        } else if let Some(warning) = &snapshot.pending_warning {
            let label = match warning.kind {
                ReminderKind::Blink => "Eye break",
                ReminderKind::Posture => "Posture break",
                ReminderKind::Water => "Hydration break",
                ReminderKind::Custom => {
                    let trimmed = warning.title.trim();
                    if trimmed.is_empty() {
                        "Custom break"
                    } else {
                        trimmed
                    }
                }
            };
            format!("ErgoBreak — {} in {}s", label, warning.seconds_until_break)
        } else if snapshot.config.paused {
            "ErgoBreak — Paused".to_string()
        } else if snapshot.work_hours.outside_work_hours {
            "ErgoBreak — Outside work hours (paused)".to_string()
        } else if snapshot.idle.is_idle {
            "ErgoBreak — Idle (timers paused)".to_string()
        } else if snapshot.dnd.active {
            format!(
                "ErgoBreak — DND active ({} left)",
                format_short_time(snapshot.dnd.remaining_seconds)
            )
        } else {
            let mut next_items: Vec<(u32, String)> = Vec::new();
            if snapshot.config.blink.enabled {
                next_items.push((snapshot.countdowns.blink_seconds, "Blink".to_string()));
            }
            if snapshot.config.posture.enabled {
                next_items.push((snapshot.countdowns.posture_seconds, "Stand".to_string()));
            }
            if snapshot.config.water.enabled {
                next_items.push((snapshot.countdowns.water_seconds, "Water".to_string()));
            }
            for custom in &snapshot.config.custom_reminders {
                if custom.enabled {
                    let secs = snapshot
                        .custom_countdowns
                        .get(&custom.id)
                        .copied()
                        .unwrap_or(custom.interval_minutes * 60);
                    next_items.push((secs, custom.title.clone()));
                }
            }
            next_items.sort_by_key(|(s, _)| *s);
            if let Some((secs, label)) = next_items.first() {
                format!("ErgoBreak — Next: {} in {}", label, format_short_time(*secs))
            } else {
                "ErgoBreak — All reminders disabled".to_string()
            }
        };
        let _ = tray.set_tooltip(Some(&text));
    }
}

fn apply_popup_action(app: &AppHandle, action: PopupAction) {
    let Some(popup) = app.get_webview_window("popup") else {
        return;
    };

    match action {
        PopupAction::None => {}
        PopupAction::Hide => {
            let _ = popup.hide();
        }
        PopupAction::Show(style) => {
            match style {
                PopupStyle::Overlay => {
                    let _ = popup.set_size(LogicalSize::new(460.0, 260.0));
                    let _ = popup.center();
                }
                PopupStyle::Corner => {
                    let width_logical = 380.0;
                    let height_logical = 216.0;
                    let _ = popup.set_size(LogicalSize::new(width_logical, height_logical));
                    if let Ok(Some(monitor)) = popup.primary_monitor() {
                        let scale = monitor.scale_factor();
                        let work = monitor.work_area();
                        let popup_w = (width_logical * scale) as i32;
                        let popup_h = (height_logical * scale) as i32;
                        let margin = (20.0 * scale) as i32;
                        let x = work.position.x + work.size.width as i32 - popup_w - margin;
                        let y = work.position.y + work.size.height as i32 - popup_h - margin;
                        let _ = popup.set_position(PhysicalPosition::new(x, y));
                    }
                }
            }
            let _ = popup.show();
            let _ = popup.set_always_on_top(true);
            if style == PopupStyle::Overlay {
                let _ = popup.set_focus();
            }
        }
    }
}

fn emit_and_sync(app: &AppHandle, snapshot: &EngineSnapshot) {
    update_tray_tooltip(app, snapshot);
    let _ = app.emit("state-updated", snapshot);
}

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

#[tauri::command]
fn get_state(runtime: State<AppRuntime>) -> EngineSnapshot {
    let mut engine = runtime.engine.lock().unwrap();
    engine.roll_day_if_needed(&today_string());
    engine.snapshot(now_unix())
}

#[tauri::command]
fn update_config(
    app: AppHandle,
    runtime: State<AppRuntime>,
    config: AppConfig,
) -> EngineSnapshot {
    let snapshot = {
        let mut engine = runtime.engine.lock().unwrap();
        engine.update_config(config);
        engine.snapshot(now_unix())
    };
    save_snapshot(&runtime.state_path, &snapshot);
    emit_and_sync(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn start_dnd(
    app: AppHandle,
    runtime: State<AppRuntime>,
    minutes: u32,
    reason: Option<String>,
) -> (DndState, EngineSnapshot) {
    let (dnd_state, action, snapshot) = {
        let mut engine = runtime.engine.lock().unwrap();
        let (dnd_state, action) = engine.start_dnd(minutes, reason);
        (dnd_state, action, engine.snapshot(now_unix()))
    };
    apply_popup_action(&app, action);
    save_snapshot(&runtime.state_path, &snapshot);
    emit_and_sync(&app, &snapshot);
    (dnd_state, snapshot)
}

#[tauri::command]
fn stop_dnd(app: AppHandle, runtime: State<AppRuntime>) -> EngineSnapshot {
    let (action, snapshot) = {
        let mut engine = runtime.engine.lock().unwrap();
        let action = engine.stop_dnd();
        (action, engine.snapshot(now_unix()))
    };
    apply_popup_action(&app, action);
    save_snapshot(&runtime.state_path, &snapshot);
    emit_and_sync(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn complete_break(app: AppHandle, runtime: State<AppRuntime>) -> EngineSnapshot {
    let (action, snapshot) = {
        let mut engine = runtime.engine.lock().unwrap();
        let action = engine.complete_active_break();
        (action, engine.snapshot(now_unix()))
    };
    apply_popup_action(&app, action);
    record_history_stats(&runtime, &snapshot.stats, true);
    save_snapshot(&runtime.state_path, &snapshot);
    emit_and_sync(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn skip_break(app: AppHandle, runtime: State<AppRuntime>) -> EngineSnapshot {
    let (action, snapshot) = {
        let mut engine = runtime.engine.lock().unwrap();
        let action = engine.skip_active_break();
        (action, engine.snapshot(now_unix()))
    };
    apply_popup_action(&app, action);
    record_history_stats(&runtime, &snapshot.stats, true);
    save_snapshot(&runtime.state_path, &snapshot);
    emit_and_sync(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn snooze_break(app: AppHandle, runtime: State<AppRuntime>) -> EngineSnapshot {
    let (action, snapshot) = {
        let mut engine = runtime.engine.lock().unwrap();
        let action = engine.snooze_active_break();
        (action, engine.snapshot(now_unix()))
    };
    apply_popup_action(&app, action);
    save_snapshot(&runtime.state_path, &snapshot);
    emit_and_sync(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn delay_warning(
    app: AppHandle,
    runtime: State<AppRuntime>,
    minutes: Option<u32>,
) -> EngineSnapshot {
    let (action, snapshot) = {
        let mut engine = runtime.engine.lock().unwrap();
        let action = engine.delay_warning(minutes);
        (action, engine.snapshot(now_unix()))
    };
    apply_popup_action(&app, action);
    save_snapshot(&runtime.state_path, &snapshot);
    emit_and_sync(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn log_water(app: AppHandle, runtime: State<AppRuntime>) -> EngineSnapshot {
    let snapshot = {
        let mut engine = runtime.engine.lock().unwrap();
        engine.log_water_glass(&today_string());
        engine.snapshot(now_unix())
    };
    record_history_stats(&runtime, &snapshot.stats, true);
    save_snapshot(&runtime.state_path, &snapshot);
    emit_and_sync(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn get_history(runtime: State<AppRuntime>, days: Option<usize>) -> Vec<DailyRecord> {
    let stats = {
        let mut engine = runtime.engine.lock().unwrap();
        engine.roll_day_if_needed(&today_string());
        engine.stats.clone()
    };
    let limit = days.unwrap_or(7).clamp(1, 30);
    let mut history = runtime.history.lock().unwrap();
    history.upsert_day(&stats);
    history.recent_days(limit)
}

#[tauri::command]
fn trigger_test_break(
    app: AppHandle,
    runtime: State<AppRuntime>,
    kind: ReminderKind,
) -> EngineSnapshot {
    let (action, snapshot) = {
        let mut engine = runtime.engine.lock().unwrap();
        let action = engine.trigger_now(kind);
        (action, engine.snapshot(now_unix()))
    };
    apply_popup_action(&app, action);
    emit_and_sync(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn trigger_custom_break(
    app: AppHandle,
    runtime: State<AppRuntime>,
    id: String,
) -> EngineSnapshot {
    let (action, snapshot) = {
        let mut engine = runtime.engine.lock().unwrap();
        let action = engine.trigger_custom_break(&id);
        (action, engine.snapshot(now_unix()))
    };
    apply_popup_action(&app, action);
    emit_and_sync(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn toggle_pause(app: AppHandle, runtime: State<AppRuntime>) -> EngineSnapshot {
    let (action, snapshot) = {
        let mut engine = runtime.engine.lock().unwrap();
        let action = engine.toggle_pause();
        (action, engine.snapshot(now_unix()))
    };
    apply_popup_action(&app, action);
    save_snapshot(&runtime.state_path, &snapshot);
    emit_and_sync(&app, &snapshot);
    snapshot
}

#[tauri::command]
fn hide_popup_window(app: AppHandle) {
    apply_popup_action(&app, PopupAction::Hide);
}

fn handle_global_shortcut(app: &AppHandle, shortcut: &Shortcut) {
    let dnd_shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyD);
    let water_shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyW);
    let runtime = app.state::<AppRuntime>();

    if shortcut == &dnd_shortcut {
        let (action, snapshot) = {
            let mut eng = runtime.engine.lock().unwrap();
            let action = if eng.dnd.active {
                eng.stop_dnd()
            } else {
                let mins = eng.config.dnd.default_duration_minutes;
                let (_, act) = eng.start_dnd(mins, Some("Global shortcut (Ctrl+Alt+D)".to_string()));
                act
            };
            (action, eng.snapshot(now_unix()))
        };
        apply_popup_action(app, action);
        save_snapshot(&runtime.state_path, &snapshot);
        emit_and_sync(app, &snapshot);
    } else if shortcut == &water_shortcut {
        let snapshot = {
            let mut eng = runtime.engine.lock().unwrap();
            eng.log_water_glass(&today_string());
            eng.snapshot(now_unix())
        };
        record_history_stats(&runtime, &snapshot.stats, true);
        save_snapshot(&runtime.state_path, &snapshot);
        emit_and_sync(app, &snapshot);
    }
}

fn register_global_shortcuts(app: &AppHandle) {
    let dnd_shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyD);
    let water_shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyW);
    for (label, shortcut) in [("Ctrl+Alt+D", dnd_shortcut), ("Ctrl+Alt+W", water_shortcut)] {
        if let Err(err) = app.global_shortcut().register(shortcut) {
            eprintln!("[ergobreak] failed to register global shortcut {label}: {err}");
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        handle_global_shortcut(app, shortcut);
                    }
                })
                .build(),
        )
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("ergobreak"));
            let state_path = data_dir.join("ergobreak_state.json");
            let history_path = data_dir.join("ergobreak_history.json");
            let engine = load_engine(&state_path);
            let initial_snapshot = engine.snapshot(now_unix());
            let mut history = HistoryStore::load(&history_path);
            history.upsert_day(&initial_snapshot.stats);
            let _ = history.save(&history_path);
            let start_hidden = initial_snapshot.config.start_minimized
                || std::env::args().any(|arg| arg == "--minimized");

            let is_first_run = !state_path.exists();
            save_snapshot(&state_path, &initial_snapshot);
            if is_first_run {
                let _ = app.autolaunch().enable();
            }

            app.manage(AppRuntime {
                engine: Mutex::new(engine),
                history: Mutex::new(history),
                state_path: state_path.clone(),
                history_path: history_path.clone(),
            });

            register_global_shortcuts(app.handle());

            if !start_hidden {
                show_main_window(app.handle());
            }

            // Build system tray menu
            let open_item = MenuItemBuilder::with_id("open", "Open Dashboard").build(app)?;
            let check_updates_item =
                MenuItemBuilder::with_id("check_updates", "Check for Updates").build(app)?;
            let dnd15_item = MenuItemBuilder::with_id("dnd_15", "DND — 15 minutes").build(app)?;
            let dnd30_item = MenuItemBuilder::with_id("dnd_30", "DND — 30 minutes").build(app)?;
            let dnd_max_item =
                MenuItemBuilder::with_id("dnd_max", "DND — Max Allowed").build(app)?;
            let dnd_off_item = MenuItemBuilder::with_id("dnd_off", "End DND Now").build(app)?;
            let pause_item =
                MenuItemBuilder::with_id("pause", "Pause / Resume Timers").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Quit ErgoBreak").build(app)?;

            let sep1 = PredefinedMenuItem::separator(app)?;
            let sep2 = PredefinedMenuItem::separator(app)?;

            let tray_menu = MenuBuilder::new(app)
                .items(&[
                    &open_item,
                    &check_updates_item,
                    &sep1,
                    &dnd15_item,
                    &dnd30_item,
                    &dnd_max_item,
                    &dnd_off_item,
                    &sep2,
                    &pause_item,
                    &quit_item,
                ])
                .build()?;

            let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                .menu(&tray_menu)
                .show_menu_on_left_click(false)
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                })
                .on_menu_event(|app, event| {
                    let runtime = app.state::<AppRuntime>();
                    match event.id().as_ref() {
                        "open" => {
                            show_main_window(app);
                        }
                        "check_updates" => {
                            show_main_window(app);
                            if let Some(win) = app.get_webview_window("main") {
                                let _ = win.emit("check-for-updates", ());
                            }
                        }
                        "dnd_15" | "dnd_30" | "dnd_max" => {
                            let mins = match event.id().as_ref() {
                                "dnd_15" => 15,
                                "dnd_30" => 30,
                                _ => {
                                    let eng = runtime.engine.lock().unwrap();
                                    eng.config.dnd.max_duration_minutes
                                }
                            };
                            let (action, snapshot) = {
                                let mut eng = runtime.engine.lock().unwrap();
                                let (_, action) =
                                    eng.start_dnd(mins, Some("Tray quick DND".to_string()));
                                (action, eng.snapshot(now_unix()))
                            };
                            apply_popup_action(app, action);
                            save_snapshot(&runtime.state_path, &snapshot);
                            emit_and_sync(app, &snapshot);
                        }
                        "dnd_off" => {
                            let (action, snapshot) = {
                                let mut eng = runtime.engine.lock().unwrap();
                                let action = eng.stop_dnd();
                                (action, eng.snapshot(now_unix()))
                            };
                            apply_popup_action(app, action);
                            save_snapshot(&runtime.state_path, &snapshot);
                            emit_and_sync(app, &snapshot);
                        }
                        "pause" => {
                            let (action, snapshot) = {
                                let mut eng = runtime.engine.lock().unwrap();
                                let action = eng.toggle_pause();
                                (action, eng.snapshot(now_unix()))
                            };
                            apply_popup_action(app, action);
                            save_snapshot(&runtime.state_path, &snapshot);
                            emit_and_sync(app, &snapshot);
                        }
                        "quit" => {
                            let snapshot = {
                                let eng = runtime.engine.lock().unwrap();
                                eng.snapshot(now_unix())
                            };
                            save_snapshot(&runtime.state_path, &snapshot);
                            app.exit(0);
                        }
                        _ => {}
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _tray = tray_builder.build(app)?;
            update_tray_tooltip(app.handle(), &initial_snapshot);

            // Spawn background 1-second authoritative ticker thread (persists every 5 seconds).
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                let mut save_counter = 0u32;
                loop {
                    std::thread::sleep(Duration::from_secs(1));
                    let idle_secs = idle::system_idle_seconds();
                    let is_fullscreen = sensors::is_fullscreen_or_presenting();
                    let now_local = Local::now();
                    let today = now_local.format("%Y-%m-%d").to_string();
                    let local_hour = now_local.hour();
                    let local_minute = now_local.minute();
                    let runtime = handle.state::<AppRuntime>();
                    let (prev_day_stats, action, snapshot) = {
                        let mut eng = runtime.engine.lock().unwrap();
                        let prev = if eng.stats.date != today {
                            Some(eng.stats.clone())
                        } else {
                            None
                        };
                        let action = eng.tick_one_second_with_context(
                            &today,
                            idle_secs,
                            local_hour,
                            local_minute,
                            is_fullscreen,
                        );
                        (prev, action, eng.snapshot(now_unix()))
                    };
                    if let Some(prev) = prev_day_stats {
                        record_history_stats(&runtime, &prev, true);
                    }
                    apply_popup_action(&handle, action);
                    emit_and_sync(&handle, &snapshot);

                    save_counter += 1;
                    if save_counter >= 5 {
                        save_counter = 0;
                        record_history_stats(&runtime, &snapshot.stats, true);
                        save_snapshot(&runtime.state_path, &snapshot);
                    }
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let app_handle = window.app_handle();
                let runtime = app_handle.state::<AppRuntime>();
                let snapshot = if window.label() == "popup" {
                    let mut eng = runtime.engine.lock().unwrap();
                    if eng.active_break.is_some() {
                        let _ = eng.skip_active_break();
                    } else if eng.pending_warning.is_some() {
                        let _ = eng.delay_warning(None);
                    }
                    eng.snapshot(now_unix())
                } else {
                    let eng = runtime.engine.lock().unwrap();
                    eng.snapshot(now_unix())
                };
                record_history_stats(&runtime, &snapshot.stats, true);
                save_snapshot(&runtime.state_path, &snapshot);
                emit_and_sync(app_handle, &snapshot);
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_state,
            update_config,
            start_dnd,
            stop_dnd,
            complete_break,
            skip_break,
            snooze_break,
            delay_warning,
            log_water,
            get_history,
            trigger_test_break,
            trigger_custom_break,
            toggle_pause,
            hide_popup_window,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if matches!(event, RunEvent::Exit | RunEvent::ExitRequested { .. }) {
            let runtime = app_handle.state::<AppRuntime>();
            let snapshot = {
                let eng = runtime.engine.lock().unwrap();
                eng.snapshot(now_unix())
            };
            record_history_stats(&runtime, &snapshot.stats, true);
            save_snapshot(&runtime.state_path, &snapshot);
        }
    });
}
