package com.mike.task_tracker

/** The Rust side of the notification's Pause / Resume button (`src/ongoing_notification.rs`). */
object OngoingNative {
  /** 1 = pause, 2 = resume. Blocks until the command has run, so call it off the main thread. */
  @JvmStatic external fun action(code: Int)
}
