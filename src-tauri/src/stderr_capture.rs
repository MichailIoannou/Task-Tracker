//! Copies the process's stderr into the app log. GTK/GLib in this process and WebKitWebProcess
//! (which inherits fd 2) print their warnings only to stderr, so they would otherwise never
//! show up in the logs. Output is still passed through to the original stderr.

use crate::logs;
use std::io::Read;
use std::os::fd::FromRawFd;
use std::time::{Duration, Instant};
use tauri::AppHandle;

/// An identical line within this window of the last logged one is dropped (floods).
const REPEAT_WINDOW: Duration = Duration::from_secs(5);

/// Splits complete lines off the front of `buf` (keeping any partial tail), dropping empty ones.
fn take_lines(buf: &mut Vec<u8>) -> Vec<String> {
    let Some(end) = buf.iter().rposition(|&b| b == b'\n') else {
        return Vec::new();
    };
    let complete: Vec<u8> = buf.drain(..=end).collect();
    String::from_utf8_lossy(&complete)
        .lines()
        .map(|l| l.trim_end().to_string())
        .filter(|l| !l.is_empty())
        .collect()
}

/// Remembers the last logged line to skip immediate repeats.
#[derive(Default)]
struct Dedup(Option<(String, Instant)>);

impl Dedup {
    fn should_log(&mut self, line: &str, now: Instant) -> bool {
        if let Some((last, at)) = &self.0 {
            if last == line && now.duration_since(*at) < REPEAT_WINDOW {
                return false;
            }
        }
        self.0 = Some((line.to_string(), now));
        true
    }
}

/// Writes all of `bytes` to `fd`, ignoring errors (the terminal may be gone).
fn write_all_fd(fd: i32, mut bytes: &[u8]) {
    while !bytes.is_empty() {
        let n = unsafe { libc::write(fd, bytes.as_ptr().cast(), bytes.len()) };
        if n <= 0 {
            return;
        }
        bytes = &bytes[n as usize..];
    }
}

/// Redirects fd 2 into a pipe read by a background thread. Call once the `LogState` is managed.
/// The thread writes only to the saved original stderr, never to fd 2, and logging prints nothing.
pub fn start(app: AppHandle) {
    unsafe {
        let mut fds = [0i32; 2];
        if libc::pipe(fds.as_mut_ptr()) != 0 {
            return;
        }
        let [read_fd, write_fd] = fds;
        let orig = libc::dup(2);
        if orig < 0 || libc::dup2(write_fd, 2) < 0 {
            libc::close(read_fd);
            libc::close(write_fd);
            return;
        }
        libc::close(write_fd);
        // Keep the pipe and the saved fd out of spawned children (fd 2 itself is inherited).
        libc::fcntl(read_fd, libc::F_SETFD, libc::FD_CLOEXEC);
        libc::fcntl(orig, libc::F_SETFD, libc::FD_CLOEXEC);

        let mut pipe = std::fs::File::from_raw_fd(read_fd);
        std::thread::spawn(move || {
            let mut dedup = Dedup::default();
            let mut pending = Vec::new();
            let mut chunk = [0u8; 4096];
            loop {
                let n = match pipe.read(&mut chunk) {
                    Ok(0) => break,
                    Ok(n) => n,
                    Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
                    Err(_) => break,
                };
                write_all_fd(orig, &chunk[..n]);
                pending.extend_from_slice(&chunk[..n]);
                for line in take_lines(&mut pending) {
                    if !dedup.should_log(&line, Instant::now()) {
                        continue;
                    }
                    logs::record(&app, "warn", "system", line);
                }
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_lines_and_keeps_partial_tail() {
        let mut buf = b"a\n\nb  \r\nc".to_vec();
        assert_eq!(take_lines(&mut buf), vec!["a", "b"]);
        assert_eq!(buf, b"c");
        buf.extend_from_slice(b"d\n");
        assert_eq!(take_lines(&mut buf), vec!["cd"]);
        assert!(buf.is_empty());
    }

    #[test]
    fn dedups_repeats_within_window() {
        let mut d = Dedup::default();
        let t = Instant::now();
        assert!(d.should_log("x", t));
        assert!(!d.should_log("x", t + Duration::from_secs(1)));
        assert!(d.should_log("y", t + Duration::from_secs(2)));
        assert!(d.should_log("y", t + Duration::from_secs(8)));
    }
}
