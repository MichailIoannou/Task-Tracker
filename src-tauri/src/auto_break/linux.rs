//! Linux probes for `auto_break`.
//!
//! - **Lock:** logind's `LockedHint` of this session (set by the KDE and GNOME lockers), else the
//!   desktop's `org.freedesktop.ScreenSaver.GetActive`; asked with `busctl`, as the app already does.
//! - **Idle:** on Wayland the `ext-idle-notify-v1` protocol (KWin, sway, Hyprland, ...): a thread on
//!   its own Wayland connection asks to be told after the idle time and back on input. It honours
//!   idle inhibitors, so a playing video that keeps the screen on is not idle. Plasma's D-Bus idle
//!   time is not supported on Wayland. Without the protocol (GNOME), Mutter's `IdleMonitor` over
//!   D-Bus. Neither: no idle time (the idle break never fires; noted once on stderr).

use super::Probe;
use std::process::Command;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Instant;

pub struct Probes {
    idle: Idle,
}

enum Idle {
    /// Not looked at yet (the first `read` picks one).
    Unknown,
    Wayland(WaylandIdle),
    Mutter,
    None,
}

impl Probes {
    pub fn new() -> Self {
        Probes { idle: Idle::Unknown }
    }

    pub fn read(&mut self, idle_threshold_secs: u64) -> Probe {
        if matches!(self.idle, Idle::Unknown) {
            self.idle = pick_idle(idle_threshold_secs);
        }
        let idle_secs = match &self.idle {
            Idle::Wayland(w) => Some(w.idle_secs(idle_threshold_secs)),
            Idle::Mutter => mutter_idle_secs(),
            Idle::Unknown | Idle::None => None,
        };
        Probe {
            idle_secs,
            locked: locked(),
        }
    }
}

fn pick_idle(threshold_secs: u64) -> Idle {
    if std::env::var_os("WAYLAND_DISPLAY").is_some() {
        match WaylandIdle::start(threshold_secs) {
            Ok(w) => return Idle::Wayland(w),
            Err(e) => eprintln!("note: Wayland idle-notify not available ({e}); trying GNOME's idle monitor"),
        }
    }
    if mutter_idle_secs().is_some() {
        return Idle::Mutter;
    }
    eprintln!("note: no idle time on this desktop; the idle break is off");
    Idle::None
}

/// `busctl` output, trimmed; None when it fails.
fn busctl(args: &[&str]) -> Option<String> {
    let out = Command::new("busctl").args(args).output().ok()?;
    out.status
        .success()
        .then(|| String::from_utf8_lossy(&out.stdout).trim().to_string())
}

/// `b true` / `b false` as a bool.
fn as_bool(reply: &str) -> Option<bool> {
    match reply {
        "b true" => Some(true),
        "b false" => Some(false),
        _ => None,
    }
}

fn locked() -> Option<bool> {
    let hint = busctl(&[
        "get-property",
        "org.freedesktop.login1",
        "/org/freedesktop/login1/session/auto",
        "org.freedesktop.login1.Session",
        "LockedHint",
    ])
    .and_then(|r| as_bool(&r));
    if hint == Some(true) {
        return hint;
    }
    let saver = busctl(&[
        "--user",
        "call",
        "org.freedesktop.ScreenSaver",
        "/ScreenSaver",
        "org.freedesktop.ScreenSaver",
        "GetActive",
    ])
    .and_then(|r| as_bool(&r));
    saver.or(hint)
}

/// GNOME: `t <milliseconds>`.
fn mutter_idle_secs() -> Option<u64> {
    let reply = busctl(&[
        "--user",
        "call",
        "org.gnome.Mutter.IdleMonitor",
        "/org/gnome/Mutter/IdleMonitor/Core",
        "org.gnome.Mutter.IdleMonitor",
        "GetIdletime",
    ])?;
    let ms: u64 = reply.strip_prefix("t ")?.parse().ok()?;
    Some(ms / 1000)
}

/// The ext-idle-notify thread's shared state: when "idled" came (None while active) and the idle
/// time it should ask for, which the thread follows when the setting changes.
struct WaylandIdle {
    idled_at: Arc<Mutex<Option<Instant>>>,
    threshold_secs: Arc<AtomicU64>,
}

impl WaylandIdle {
    /// Connects and binds on the caller's thread (so a missing protocol is known at once), then
    /// hands the connection to the thread.
    fn start(threshold_secs: u64) -> Result<Self, String> {
        let session = wl::Session::connect()?;
        let idled_at = Arc::new(Mutex::new(None));
        let threshold = Arc::new(AtomicU64::new(threshold_secs));
        let (i, t) = (idled_at.clone(), threshold.clone());
        std::thread::Builder::new()
            .name("idle-notify".into())
            .spawn(move || {
                if let Err(e) = session.run(i, t) {
                    eprintln!("warning: Wayland idle-notify stopped: {e}");
                }
            })
            .map_err(|e| e.to_string())?;
        Ok(WaylandIdle {
            idled_at,
            threshold_secs: threshold,
        })
    }

    /// The notification only says "idle for the threshold now", so the idle time is the threshold
    /// plus the time since; 0 while active.
    fn idle_secs(&self, threshold_secs: u64) -> u64 {
        if self.threshold_secs.swap(threshold_secs, Ordering::Relaxed) != threshold_secs {
            return 0;
        }
        let at = *self.idled_at.lock().unwrap_or_else(|e| e.into_inner());
        at.map_or(0, |t| threshold_secs + t.elapsed().as_secs())
    }
}

mod wl {
    use std::os::fd::AsRawFd;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::sync::{Arc, Mutex};
    use std::time::Instant;
    use wayland_client::globals::{registry_queue_init, GlobalListContents};
    use wayland_client::protocol::{wl_registry, wl_seat};
    use wayland_client::{Connection, Dispatch, EventQueue, QueueHandle};
    use wayland_protocols::ext::idle_notify::v1::client::ext_idle_notification_v1::{
        self, ExtIdleNotificationV1,
    };
    use wayland_protocols::ext::idle_notify::v1::client::ext_idle_notifier_v1::ExtIdleNotifierV1;

    pub struct State {
        idled_at: Arc<Mutex<Option<Instant>>>,
    }

    pub struct Session {
        queue: EventQueue<State>,
        seat: wl_seat::WlSeat,
        notifier: ExtIdleNotifierV1,
    }

    impl Session {
        pub fn connect() -> Result<Self, String> {
            let conn = Connection::connect_to_env().map_err(|e| e.to_string())?;
            let (globals, queue) = registry_queue_init::<State>(&conn).map_err(|e| e.to_string())?;
            let qh = queue.handle();
            let seat = globals
                .bind::<wl_seat::WlSeat, _, _>(&qh, 1..=1, ())
                .map_err(|e| format!("no seat: {e}"))?;
            let notifier = globals
                .bind::<ExtIdleNotifierV1, _, _>(&qh, 1..=1, ())
                .map_err(|e| format!("no ext_idle_notifier_v1: {e}"))?;
            Ok(Session {
                queue,
                seat,
                notifier,
            })
        }

        /// Waits for events (a second at a time, so a changed threshold is picked up) for good.
        pub fn run(
            mut self,
            idled_at: Arc<Mutex<Option<Instant>>>,
            threshold: Arc<AtomicU64>,
        ) -> Result<(), String> {
            let qh = self.queue.handle();
            let mut state = State {
                idled_at: idled_at.clone(),
            };
            let mut secs = threshold.load(Ordering::Relaxed);
            let mut note = self.watch(&qh, secs);
            loop {
                let wanted = threshold.load(Ordering::Relaxed);
                if wanted != secs {
                    note.destroy();
                    *idled_at.lock().unwrap_or_else(|e| e.into_inner()) = None;
                    secs = wanted;
                    note = self.watch(&qh, secs);
                }
                self.queue
                    .dispatch_pending(&mut state)
                    .map_err(|e| e.to_string())?;
                self.queue.flush().map_err(|e| e.to_string())?;
                let Some(guard) = self.queue.prepare_read() else {
                    continue;
                };
                let mut fd = libc::pollfd {
                    fd: guard.connection_fd().as_raw_fd(),
                    events: libc::POLLIN,
                    revents: 0,
                };
                // SAFETY: one valid pollfd for the connection's open socket.
                let ready = unsafe { libc::poll(&mut fd, 1, 1000) };
                if ready > 0 {
                    guard.read().map_err(|e| e.to_string())?;
                }
            }
        }

        fn watch(&self, qh: &QueueHandle<State>, secs: u64) -> ExtIdleNotificationV1 {
            let ms = (secs * 1000).min(u64::from(u32::MAX)) as u32;
            self.notifier.get_idle_notification(ms, &self.seat, qh, ())
        }
    }

    impl Dispatch<wl_registry::WlRegistry, GlobalListContents> for State {
        fn event(
            _: &mut Self,
            _: &wl_registry::WlRegistry,
            _: wl_registry::Event,
            _: &GlobalListContents,
            _: &Connection,
            _: &QueueHandle<Self>,
        ) {
        }
    }

    impl Dispatch<wl_seat::WlSeat, ()> for State {
        fn event(
            _: &mut Self,
            _: &wl_seat::WlSeat,
            _: wl_seat::Event,
            _: &(),
            _: &Connection,
            _: &QueueHandle<Self>,
        ) {
        }
    }

    impl Dispatch<ExtIdleNotifierV1, ()> for State {
        fn event(
            _: &mut Self,
            _: &ExtIdleNotifierV1,
            _: <ExtIdleNotifierV1 as wayland_client::Proxy>::Event,
            _: &(),
            _: &Connection,
            _: &QueueHandle<Self>,
        ) {
        }
    }

    impl Dispatch<ExtIdleNotificationV1, ()> for State {
        fn event(
            state: &mut Self,
            _: &ExtIdleNotificationV1,
            event: ext_idle_notification_v1::Event,
            _: &(),
            _: &Connection,
            _: &QueueHandle<Self>,
        ) {
            let mut at = state.idled_at.lock().unwrap_or_else(|e| e.into_inner());
            match event {
                ext_idle_notification_v1::Event::Idled => *at = Some(Instant::now()),
                ext_idle_notification_v1::Event::Resumed => *at = None,
                _ => {}
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::as_bool;

    #[test]
    fn busctl_booleans() {
        assert_eq!(as_bool("b true"), Some(true));
        assert_eq!(as_bool("b false"), Some(false));
        assert_eq!(as_bool(""), None);
    }
}
