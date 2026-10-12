//! Helpers shared by the unit tests of `day`, `store` and `tracking`.
use crate::store::{NewTask, Stretch, TaskStatus};
use chrono::{DateTime, Local, TimeZone};

/// An instant on the given day of March 2026.
pub fn at(day: u32, h: u32, m: u32, s: u32) -> DateTime<Local> {
    Local.with_ymd_and_hms(2026, 3, day, h, m, s).unwrap()
}

pub fn new_task(status: TaskStatus) -> NewTask {
    NewTask {
        title: "Write".into(),
        date: Some("2026-01-02".into()),
        duration: 1.5,
        status,
        tag_ids: vec![],
    }
}

pub fn span(from: DateTime<Local>, to: DateTime<Local>) -> Stretch {
    Stretch::tracked(from.to_rfc3339(), to.to_rfc3339())
}
