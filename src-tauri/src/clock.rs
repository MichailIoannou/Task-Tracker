//! The one source of "now" for the backend. Production code calls `now()`; the pure modules take
//! the instant as a parameter and are handed this one. Under `cargo test` the clock can be pinned
//! per thread (`pin` returns a guard that restores the real clock on drop), so command-level tests
//! do not depend on the time of day. In a normal build there is no extra state at all.

use chrono::{DateTime, Local};

#[cfg(not(test))]
pub fn now() -> DateTime<Local> {
    Local::now()
}

#[cfg(test)]
thread_local! {
    static PINNED: std::cell::Cell<Option<DateTime<Local>>> = const { std::cell::Cell::new(None) };
}

#[cfg(test)]
pub fn now() -> DateTime<Local> {
    PINNED.with(|p| p.get()).unwrap_or_else(Local::now)
}

/// Sets the pinned instant of this thread (`None`: the real clock).
#[cfg(test)]
pub fn set(t: Option<DateTime<Local>>) {
    PINNED.with(|p| p.set(t));
}

/// Pins this thread's clock until the guard is dropped.
#[cfg(test)]
pub struct Pinned(Option<DateTime<Local>>);

#[cfg(test)]
pub fn pin(t: DateTime<Local>) -> Pinned {
    let before = PINNED.with(|p| p.replace(Some(t)));
    Pinned(before)
}

#[cfg(test)]
impl Drop for Pinned {
    fn drop(&mut self) {
        set(self.0);
    }
}
