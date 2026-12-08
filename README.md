# ErgoBreak

A lightweight desktop break & hydration reminder built with **Tauri v2**, **Rust**, and **React + TypeScript** to protect your eyes, back, and hydration during long computer sessions.

## Features

- **Independent Wellness Timers & Custom User Reminders**
  - **Blink & Eyes** (20-20-20 dry-eye relief)
  - **Stand & Back** (posture & stretch break)
  - **Drink Water** (hydration prompt + daily glass counter)
  - **Custom User Reminders** (create up to 12 custom breaks with custom titles, prompt tips, geometric icons, intervals, break durations, Overlay/Corner popup style, and chime toggles)
  - Automatic collision staggering so multiple popups never fire at the exact same second.
- **Full-Width Tabbed Sidebar Workspace**
  - Clean desktop navigation sidebar (`Timers`, `Reminders`, `History`, `Settings`) with fluid multi-column countdown grids, 2x2 bento settings cards, and quick **Pause / Resume** and update status controls.
- **Time-Capped Do Not Disturb (DND)**
  - Quick presets (`15m`, `30m`, `Max`) and custom duration with an optional note.
  - Hard per-session cap (configurable `5–180m`) and optional daily DND budget so DND never stays on indefinitely.
  - Auto-expires when time runs out, with optional staggered catch-up for overdue breaks.
- **Persistent Confirmation Popups**
  - Choose between a centered **Overlay** or a compact **Corner Card** per reminder.
  - By default, popups stay open until you confirm **Done**, **Snooze**, or **Skip**—so reminders don't silently disappear if you weren't looking.
- **Guided Multi-Step Exercises**
  - Step-by-step eye drills (20-20-20 Focus Shift, Slow Blink Reset, Warm Palming) and desk stretches (Cervical Chin Tucks, Shoulder Blade Rolls, Standing Lumbar Stretch, Standing Calf & Hip Stretch) during active breaks.
- **10-Second Pre-Break Warning & Quick Delay**
  - Configurable corner heads-up warning (`0–60s`, default `10s`) before centered **Overlay** breaks pop up, with a **Delay 2m** action so breaks never catch you mid-sentence.
- **Smart Fullscreen Auto-DND & Idle/AFK Detection**
  - Detects fullscreen apps, games, and presentation mode on Windows (`SHQueryUserNotificationState`) to automatically activate a short, time-capped DND session (strictly within `maxDurationMinutes`).
  - Idle / AFK detection (`GetLastInputInfo`) automatically pauses timers when you step away and resets eye/posture timers after extended absence.
- **Work Hours Schedule & Late-Night Wind-Down**
  - Configure active work hours (e.g., `09:00–20:00`) and a late-night wind-down alert hour (default `22:00`); timers pause quietly outside your schedule.
- **7-Day Habit History & Insights**
  - Rolling daily history persisted up to 30 days, with a dedicated **History** tab showing 7-day totals and daily breakdowns for eye breaks, posture stretches, hydration, and DND minutes.
- **Chime Volume & Global Shortcuts**
  - Configurable gentle chime volume (`0%–100%`) with test preview and subtle pre-break warning tick.
  - Global keyboard shortcuts (`Ctrl+Alt+D` to toggle DND, `Ctrl+Alt+W` to log `+1` water glass).
- **Background Tray & Windows Startup**
  - Authoritative 1-second Rust timer thread (no background WebView throttling).
  - Single-instance guard, persistent JSON state across restarts, system tray quick controls, and optional **Launch on Windows startup** (`--minimized`).

## Development Setup

### Prerequisites
- [Node.js](https://nodejs.org/) (v20+)
- [Rust](https://www.rust-lang.org/tools/install) (`rustc` & `cargo`)
- On Windows: Microsoft Visual Studio C++ Build Tools & Edge WebView2 Runtime
- On macOS: Xcode Command Line Tools

### Commands

```bash
# Install frontend dependencies
npm install

# Run in development mode (hot reload + native window)
npm run tauri dev

# Build production executable & installers
npm run tauri build

# Run Rust engine unit tests
cd src-tauri && cargo test

# Type-check & build frontend only
npm run build
```

## Project Structure

- `src/` — React + TypeScript dashboard, history view, guided exercises, and popup views
- `src-tauri/src/engine.rs` — Core timer, pre-break warning, work hours, DND cap, and persistence state machine + unit tests
- `src-tauri/src/idle.rs` — Windows idle/AFK detection (`GetLastInputInfo`)
- `src-tauri/src/sensors.rs` — Windows fullscreen & presentation mode detection (`SHQueryUserNotificationState`)
- `src-tauri/src/history.rs` — Rolling 30-day daily habit history JSON store + unit tests
- `src-tauri/src/lib.rs` — Tauri runtime, system tray, global shortcuts, multi-window management, and autostart/single-instance setup
- `src-tauri/icons/` — App icons and Windows NSIS/WiX installer artwork

## Download & Windows SmartScreen

Pre-built Windows and macOS installers are available on the [GitHub Releases](https://github.com/amitsarkar2016/ergo-break/releases) page. Every release binary is compiled transparently from source by [GitHub Actions](.github/workflows/release.yml) without manual local builds.

Until SignPath Foundation open-source code signing is active on release builds, Windows Defender SmartScreen may display an **"Unknown publisher"** warning when launching the installer for the first time. After verifying that the release checksums/run match the GitHub Actions workflow on this repository, click **More info** and then **Run anyway** to proceed.

## Privacy Policy

ErgoBreak runs 100% locally on your device:

- **Zero Telemetry or Tracking**: ErgoBreak collects no telemetry, analytics, crash reports, usage metrics, or personal data.
- **Local-Only Storage**: Settings and rolling 30-day habit history are stored exclusively as JSON files in your local operating system's app data directory and never leave your machine.
- **Update Checks Only**: The only outbound network request made by the application is an HTTPS check to GitHub Releases (`https://github.com/amitsarkar2016/ergo-break/releases/latest/download/latest.json`) to check for new versions.

## Code Signing Policy

Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- **Committers, Maintainers & Approvers**: Amit Sarkar ([@amitsarkar2016](https://github.com/amitsarkar2016))
- **Build Integrity**: Official binaries are built exclusively on GitHub-hosted runners directly from the `main` branch (and release tags on `main`).

## Contributing

Contributions, bug reports, and forks are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

Licensed under the [MIT License](LICENSE).
