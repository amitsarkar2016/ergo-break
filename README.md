# ErgoBreak

A lightweight desktop break & hydration reminder built with **Tauri v2**, **Rust**, and **React + TypeScript** to protect your eyes, back, and hydration during long computer sessions.

## Features

- **Independent Wellness Timers**
  - **Blink & Eyes** (20-20-20 dry-eye relief)
  - **Stand & Back** (posture & stretch break)
  - **Drink Water** (hydration prompt + daily glass counter)
  - Automatic collision staggering so multiple popups never fire at the exact same second.
- **Time-Capped Do Not Disturb (DND)**
  - Quick presets (`15m`, `30m`, `Max`) and custom duration with an optional note.
  - Hard per-session cap (configurable `5–180m`) and optional daily DND budget so DND never stays on indefinitely.
  - Auto-expires when time runs out, with optional staggered catch-up for overdue breaks.
- **Persistent Confirmation Popups**
  - Choose between a centered **Overlay** or a compact **Corner Card** per reminder.
  - By default, popups stay open until you confirm **Done**, **Snooze**, or **Skip**—so reminders don't silently disappear if you weren't looking.
- **Background Tray & Windows Startup**
  - Authoritative 1-second Rust timer thread (no background WebView throttling).
  - Single-instance guard, persistent JSON state across restarts, system tray quick controls, and optional **Launch on Windows startup** (`--minimized`).

## Roadmap

Planned upcoming features (tracked feature-by-feature):
- Idle / AFK detection (`GetLastInputInfo`)
- 10-second pre-break heads-up notification
- Smart auto-DND for fullscreen apps / calls (within the hard DND cap)
- Guided stretch & eye exercise routines
- Work hours schedule & wind-down alert
- 7-day habit history view
- Global hotkeys & chime volume control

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

- `src/` — React + TypeScript dashboard & popup views
- `src-tauri/src/engine.rs` — Core timer, DND cap, and persistence state machine + unit tests
- `src-tauri/src/lib.rs` — Tauri runtime, system tray, multi-window management, and autostart/single-instance setup
- `src-tauri/icons/` — App icons and Windows NSIS/WiX installer artwork

## Contributing

Contributions, bug reports, and forks are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

Licensed under the [MIT License](LICENSE).
