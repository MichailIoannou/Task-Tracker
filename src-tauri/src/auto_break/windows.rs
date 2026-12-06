//! Windows probes for `auto_break`: the idle time from `GetLastInputInfo` and the lock state from the
//! session's flags (`WTSQuerySessionInformationW`, `WTSSessionInfoEx`). Both are cheap calls, asked
//! every round; nothing is registered with the system.

use super::Probe;
use windows_sys::Win32::System::RemoteDesktop::{
    WTSFreeMemory, WTSQuerySessionInformationW, WTSSessionInfoEx, WTSINFOEXW, WTS_CURRENT_SERVER_HANDLE,
    WTS_CURRENT_SESSION, WTS_SESSIONSTATE_LOCK,
};
use windows_sys::Win32::System::SystemInformation::GetTickCount;
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};

pub struct Probes;

impl Probes {
    pub fn new() -> Self {
        Probes
    }

    pub fn read(&mut self, _idle_threshold_secs: u64) -> Probe {
        Probe {
            idle_secs: idle_secs(),
            locked: locked(),
        }
    }
}

/// Seconds since the last keyboard or mouse input in this session.
fn idle_secs() -> Option<u64> {
    let mut info = LASTINPUTINFO {
        cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
        dwTime: 0,
    };
    // SAFETY: `info` is a valid LASTINPUTINFO with its size set, as the call requires.
    if unsafe { GetLastInputInfo(&mut info) } == 0 {
        return None;
    }
    // Both are milliseconds since boot as u32, wrapping every 49.7 days.
    let now = unsafe { GetTickCount() };
    Some(u64::from(now.wrapping_sub(info.dwTime)) / 1000)
}

/// Whether this session's desktop is locked.
fn locked() -> Option<bool> {
    let mut buf: *mut u16 = std::ptr::null_mut();
    let mut bytes = 0u32;
    // SAFETY: out-pointers to locals; on success the buffer is a WTSINFOEXW owned by the system,
    // read once and freed with WTSFreeMemory.
    unsafe {
        if WTSQuerySessionInformationW(
            WTS_CURRENT_SERVER_HANDLE,
            WTS_CURRENT_SESSION,
            WTSSessionInfoEx,
            &mut buf,
            &mut bytes,
        ) == 0
            || buf.is_null()
        {
            return None;
        }
        let info = &*(buf as *const WTSINFOEXW);
        let flags = (info.Level == 1).then_some(info.Data.WTSInfoExLevel1.SessionFlags);
        WTSFreeMemory(buf.cast());
        flags.map(|f| f as u32 == WTS_SESSIONSTATE_LOCK)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Asks the real system: the tests run in an unlocked session with some input in it.
    #[test]
    fn the_probes_answer_on_this_machine() {
        let p = Probes::new().read(600);
        assert!(p.idle_secs.is_some());
        assert_eq!(p.locked, Some(false));
    }
}
