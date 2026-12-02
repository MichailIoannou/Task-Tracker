//! Automatic breaks (desktop): a break when the screen is locked, and the task again on unlock;
//! a break after a stretch without keyboard or mouse input, dated back to when the input stopped.
//! One thread asks the system every `POLL` for the idle time and the lock state
//! (`platform::Probes`), `Watch::decide` (pure, tested) turns that into an action, and the action
//! runs through the same tracking code as the Pause / Resume buttons (one `apply`, one undo step).
//! Settings: `settings::AutoBreak`. The TS side only edits the settings.

use crate::settings::AutoBreak;
use crate::timer::Timer;

#[cfg(windows)]
#[path = "auto_break/windows.rs"]
mod platform;
#[cfg(target_os = "linux")]
#[path = "auto_break/linux.rs"]
mod platform;

/// What the system said this round; None where it cannot tell (treated as not locked / no idle).
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Probe {
    pub idle_secs: Option<u64>,
    pub locked: Option<bool>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Cause {
    Lock,
    Idle,
}

#[derive(Debug, PartialEq)]
pub enum Action {
    /// Pause the tracked task into a break that began `back_secs` ago.
    Pause { back_secs: u64, cause: Cause },
    /// End the break the lock started and go back to its task.
    Resume,
}

/// What the watcher remembers between rounds (memory only: a restart forgets it).
#[derive(Debug, Default)]
pub struct Watch {
    locked: bool,
    /// The idle stretch going on now has had its break (or found nothing to pause).
    idle_handled: bool,
    /// The break task of the break this watcher started, and why.
    started: Option<(String, Cause)>,
}

impl Watch {
    /// One round. Lock (the moment it is seen): pause a tracked task. Unlock: resume, if the break
    /// running is still the one the lock started. Idle for `idle_mins`: pause a tracked task into a
    /// break that began when the input stopped, once per idle stretch, unless the lock already
    /// does it. Never during a break or with nothing timed; returning from idle does not resume.
    pub fn decide(&mut self, cfg: AutoBreak, probe: Probe, timer: Option<&Timer>) -> Option<Action> {
        let locked = probe.locked.unwrap_or(false);
        let (lock_edge, unlock_edge) = (locked && !self.locked, !locked && self.locked);
        self.locked = locked;
        let idle = probe.idle_secs.unwrap_or(0);
        let idle_long = idle >= cfg.idle_mins * 60;
        let tracking = timer.is_some_and(|t| !t.is_break);
        if unlock_edge {
            if let Some((id, Cause::Lock)) = &self.started {
                let ours = timer.is_some_and(|t| t.is_break && &t.task_id == id);
                self.started = None;
                if ours && cfg.on_lock {
                    return Some(Action::Resume);
                }
            }
        }
        if lock_edge && cfg.on_lock && tracking {
            // Already idle long enough (the idle break off): the break starts where the input stopped.
            let back_secs = if idle_long { idle } else { 0 };
            return Some(Action::Pause {
                back_secs,
                cause: Cause::Lock,
            });
        }
        if !idle_long {
            self.idle_handled = false;
            return None;
        }
        if self.idle_handled || !cfg.on_idle || (locked && cfg.on_lock) {
            return None;
        }
        self.idle_handled = true;
        tracking.then_some(Action::Pause {
            back_secs: idle,
            cause: Cause::Idle,
        })
    }

    /// After a pause ran: remembers the break it started (`timer` is the timer now).
    pub fn paused(&mut self, timer: Option<&Timer>, cause: Cause) {
        self.started = timer.filter(|t| t.is_break).map(|t| (t.task_id.clone(), cause));
    }
}

#[cfg(any(windows, target_os = "linux"))]
pub use watcher::spawn;

/// No probes on other desktops (macOS): nothing is watched.
#[cfg(all(desktop, not(any(windows, target_os = "linux"))))]
pub fn spawn<R: tauri::Runtime>(_app: tauri::AppHandle<R>) {}

#[cfg(any(windows, target_os = "linux"))]
mod watcher {
    use super::*;
    use crate::tracking::TimerState;
    use std::time::Duration;
    use tauri::{AppHandle, Manager, Runtime};

    const POLL: Duration = Duration::from_secs(5);

    /// Starts the watcher thread (after the timer state is managed).
    pub fn spawn<R: Runtime>(app: AppHandle<R>) {
        let started = std::thread::Builder::new()
            .name("auto-break".into())
            .spawn(move || run(app));
        if let Err(e) = started {
            eprintln!("warning: automatic breaks not started: {e}");
        }
    }

    fn run<R: Runtime>(app: AppHandle<R>) {
        let mut probes = platform::Probes::new();
        let mut watch = Watch::default();
        loop {
            std::thread::sleep(POLL);
            let cfg = crate::settings::auto_break(&app);
            if !cfg.on_lock && !cfg.on_idle {
                watch = Watch::default();
                continue;
            }
            let probe = probes.read(cfg.idle_mins * 60);
            let Some(timers) = app.try_state::<TimerState>() else {
                continue;
            };
            let timer = timers.get().ok().flatten();
            if let Some(action) = watch.decide(cfg, probe, timer.as_ref()) {
                act(&app, &mut watch, action);
            }
        }
    }

    fn act<R: Runtime>(app: &AppHandle<R>, watch: &mut Watch, action: Action) {
        let done = match action {
            Action::Pause { back_secs, cause } => {
                let why = match cause {
                    Cause::Lock => "the screen was locked".to_string(),
                    Cause::Idle => {
                        let since = crate::clock::now() - chrono::Duration::seconds(back_secs as i64);
                        format!("no input since {}", since.format("%H:%M"))
                    }
                };
                let done = crate::tracking::pause_timer_back_with(app, back_secs, &why);
                let timer = app.state::<TimerState>().get().ok().flatten();
                watch.paused(timer.as_ref(), cause);
                done
            }
            Action::Resume => {
                crate::logs::info(
                    app,
                    "the screen was unlocked: back to the paused task".to_string(),
                );
                crate::tracking::resume_timer_with(app)
            }
        };
        if let Err(e) = done {
            eprintln!("warning: automatic break: {e}");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cfg() -> AutoBreak {
        AutoBreak::default()
    }

    fn task() -> Timer {
        Timer::new("t".into(), 3600, 60)
    }

    fn brk(id: &str) -> Timer {
        Timer::new_break(id.into(), Some("t".into()))
    }

    fn probe(idle: u64, locked: bool) -> Probe {
        Probe {
            idle_secs: Some(idle),
            locked: Some(locked),
        }
    }

    #[test]
    fn a_lock_pauses_the_task_and_the_unlock_resumes_it() {
        let mut w = Watch::default();
        let t = task();
        let pause = w.decide(cfg(), probe(3, true), Some(&t));
        assert_eq!(
            pause,
            Some(Action::Pause {
                back_secs: 0,
                cause: Cause::Lock
            })
        );
        let b = brk("b1");
        w.paused(Some(&b), Cause::Lock);
        // Still locked: nothing more, however long.
        assert_eq!(w.decide(cfg(), probe(3000, true), Some(&b)), None);
        assert_eq!(w.decide(cfg(), probe(0, false), Some(&b)), Some(Action::Resume));
    }

    #[test]
    fn the_unlock_resumes_nothing_once_another_task_or_break_took_over() {
        let mut w = Watch::default();
        w.decide(cfg(), probe(0, true), Some(&task()));
        w.paused(Some(&brk("b1")), Cause::Lock);
        assert_eq!(w.decide(cfg(), probe(0, false), Some(&brk("other"))), None);
        // A break that was running before the lock is left alone.
        let mut w = Watch::default();
        assert_eq!(w.decide(cfg(), probe(0, true), Some(&brk("b0"))), None);
        assert_eq!(w.decide(cfg(), probe(0, false), Some(&brk("b0"))), None);
    }

    #[test]
    fn ten_minutes_idle_pauses_once_dated_back_and_coming_back_does_not_resume() {
        let mut w = Watch::default();
        let t = task();
        assert_eq!(w.decide(cfg(), probe(599, false), Some(&t)), None);
        assert_eq!(
            w.decide(cfg(), probe(603, false), Some(&t)),
            Some(Action::Pause {
                back_secs: 603,
                cause: Cause::Idle
            })
        );
        let b = brk("b1");
        w.paused(Some(&b), Cause::Idle);
        assert_eq!(w.decide(cfg(), probe(608, false), Some(&b)), None);
        assert_eq!(w.decide(cfg(), probe(1, false), Some(&b)), None);
        // An unlock never resumes an idle break.
        assert_eq!(w.decide(cfg(), probe(700, true), Some(&b)), None);
        assert_eq!(w.decide(cfg(), probe(0, false), Some(&b)), None);
    }

    #[test]
    fn idle_counts_again_after_input() {
        let mut w = Watch::default();
        let t = task();
        assert!(w.decide(cfg(), probe(600, false), Some(&t)).is_some());
        // The user started the task again, then went away again.
        assert_eq!(w.decide(cfg(), probe(2, false), Some(&t)), None);
        assert!(w.decide(cfg(), probe(601, false), Some(&t)).is_some());
    }

    #[test]
    fn nothing_during_a_break_or_with_nothing_timed() {
        let mut w = Watch::default();
        assert_eq!(w.decide(cfg(), probe(900, false), Some(&brk("b"))), None);
        assert_eq!(w.decide(cfg(), probe(900, true), None), None);
    }

    #[test]
    fn the_switches_turn_each_rule_off_and_the_threshold_is_the_setting() {
        let t = task();
        let no_lock = AutoBreak {
            on_lock: false,
            ..cfg()
        };
        let mut w = Watch::default();
        assert_eq!(w.decide(no_lock, probe(0, true), Some(&t)), None);
        // Locked with the lock rule off: the idle rule still applies.
        assert!(w.decide(no_lock, probe(600, true), Some(&t)).is_some());
        let no_idle = AutoBreak {
            on_idle: false,
            ..cfg()
        };
        assert_eq!(
            Watch::default().decide(no_idle, probe(5000, false), Some(&t)),
            None
        );
        let five = AutoBreak {
            idle_mins: 5,
            ..cfg()
        };
        assert!(Watch::default()
            .decide(five, probe(300, false), Some(&t))
            .is_some());
    }

    #[test]
    fn a_lock_after_a_long_idle_with_the_idle_rule_off_starts_where_the_input_stopped() {
        let no_idle = AutoBreak {
            on_idle: false,
            ..cfg()
        };
        let mut w = Watch::default();
        assert_eq!(
            w.decide(no_idle, probe(900, true), Some(&task())),
            Some(Action::Pause {
                back_secs: 900,
                cause: Cause::Lock
            })
        );
    }

    #[test]
    fn unknown_readings_count_as_unlocked_and_active() {
        let mut w = Watch::default();
        assert_eq!(w.decide(cfg(), Probe::default(), Some(&task())), None);
    }
}
