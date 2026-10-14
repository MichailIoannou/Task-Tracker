# Task Tracker

A desktop task tracker built with Tauri 2 and SvelteKit (Svelte 5, TypeScript, Tailwind v4, shadcn-svelte). Tasks are organised by day, week and calendar, and have a status, tags and a duration in hours. A small always-on-top popup window shows a countdown timer for the task being worked on.

## Prerequisites

- [bun](https://bun.sh)
- Rust toolchain (stable, via rustup)
- Tauri 2 system dependencies; on Linux see https://v2.tauri.app/start/prerequisites/ (WebKitGTK, GTK 3 and related packages)

## Commands

```sh
bun install              # install dependencies
bun run tauri dev        # run the app with hot reload (Vite on port 1420)
bun run tauri build      # produce a release bundle
bun run check            # svelte-check / TypeScript
bun run test             # Vitest unit tests (frontend helpers)
cargo test               # Rust tests, run inside src-tauri/
```

## Publishing

```sh
bun run publish:linux      # AppImage (on Linux)
bun run publish:windows    # .exe (on Windows, or cross-compiled on Linux)
```

Output goes to the top-level `Publish/` folder (git-ignored) as `Task-Tracker-YYYY-MM-DD-HH-MM.appimage` / `.exe` (local time).

- The commands run `scripts/publish.mjs`, which picks the build for the machine it runs on, so the same command works on Linux and on Windows.
- On Windows, `publish:windows` builds natively with the MSVC Rust toolchain (no `bash` needed). `publish:linux` and `publish:android` are for a Linux machine.
- On Linux, `publish:windows` cross-compiles (`scripts/publish.sh`) and needs the Rust target (`rustup target add x86_64-pc-windows-gnu`) and the MinGW linker (`sudo pacman -S mingw-w64-gcc`). The script checks for both before building.
- The `.exe` is the bare executable (no installer) and needs the WebView2 runtime, which ships with Windows 10/11.
- WebStorm run configurations are shared in `.run/`: "tauri dev" and a "Publish" folder with "linux" and "windows".

## Architecture

- Two windows, defined in `src-tauri/tauri.conf.json`: `main` (route `/`) and `popup` (route `/popup`, small, undecorated, always on top, positioned bottom-right on startup).
- Frontend is a static SPA (`adapter-static`, SSR off). Routes live in `src/routes/`: the main window uses `(main)/` with `calendar`, `weekly`, `today`, `task/[id]` and `settings`; the popup is `popup/`.
- `src/lib/components/` holds Svelte components (`layout`, `main`, `shared`, `popup`, and `ui` for generated shadcn-svelte). `src/lib/stores/` holds the stores (`tasks`, `timer`, `day`, `ui`, `settings`). Helpers are in `src/lib/` (`api.ts` for Tauri command wrappers, `types.ts`, `constants.ts`, `utils.ts`, `dates.ts`).
- Backend, in `src-tauri/src/`:
  - `store.rs`: data model and persistence. All data is one `data.json` file in the platform app data directory, rewritten on every change.
  - `commands.rs`: Tauri commands called from the frontend.
  - `timer.rs`: timer state, kept in memory (not persisted across restarts) and ticked once a second from a background thread in `lib.rs`.
- Stores are updated only from backend events (`task-created`, `task-updated`, `task-deleted`, `tags-changed`, `timer-tick`, `timer-elapsed`, `day-changed`), so both windows share a single update path.
- Dates are local `YYYY-MM-DD` strings.

## Linux / Wayland

The app runs natively on Wayland (set `GDK_BACKEND=x11` yourself to force XWayland). Wayland compositors ignore client-requested window positions and always-on-top, so on KDE Plasma the app installs a KWin window rule (group `7c1f5e0a-4d6b-4e0f-9a52-7a5c7e1d2b01` in `~/.config/kwinrulesrc`) at startup that pins the popup (title `Task Timer`) bottom-right, above other windows, and out of the taskbar/pager/switcher, then asks KWin to reload. The rule is only rewritten when its position changes. Other Wayland desktops get no such rule, so the popup is positioned and raised by the compositor as it sees fit.

### Global shortcut for the popup

On Windows the app registers the key itself: **Ctrl+Shift+Q** shows or hides the popup from anywhere (`popup::WINDOWS_SHORTCUT`). Settings → Shortcuts shows whichever of the two ways applies to the system the app runs on. The rest of this section is the Linux way.

The app is single-instance. Launching it again with `--show-popup` makes the running instance show the popup (bottom-right, focused); a plain second launch just raises the main window. Wayland apps cannot grab global keys themselves, so bind that command to a key in the desktop instead. In KDE: System Settings → Keyboard → Shortcuts → Add New → Command or Script.

The command does not need the app's path. The running instance listens on the session D-Bus, so this works for any build (dev, AppImage, wherever it lives):

```sh
busctl --user call com.mike.task-tracker.SingleInstance /com/mike/task_tracker/SingleInstance org.SingleInstance.DBus ExecuteCallback ass -- 2 task-tracker --show-popup ""
```

Running the executable again with `--show-popup` does the same thing, if you prefer that.

## Project documents

`Project Overview/` contains `PROJECT.md` (specification, with an "As-built notes" section where the code differs from the plan), `TASKS.md` (task queue) and `NOTES.md` (inbox).
