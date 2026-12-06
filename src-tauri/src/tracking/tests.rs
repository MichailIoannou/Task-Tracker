use super::*;
use crate::changes::{announce, apply, Changes};
use crate::commands::import_text;
use crate::store::Store;
use crate::store::{NewTask, TaskStatus};
use crate::timer::SavedTimer;
use std::sync::Arc;
use tauri::test::{mock_builder, mock_context, noop_assets, MockRuntime};
use tauri::{App, Listener};

const EVENTS: [&str; 8] = [
    "tasks-reordered",
    "task-created",
    "task-updated",
    "task-deleted",
    "day-changed",
    "timer-tick",
    "tags-changed",
    "log-added",
];

struct Harness {
    app: App<MockRuntime>,
    events: Arc<Mutex<Vec<String>>>,
    // Pins this thread's clock for the test; restores it when the harness is dropped.
    _clock: crate::clock::Pinned,
}

/// The fixed instant every test starts at: a fixed date (nothing depends on the real one, so no
/// test can straddle midnight or a changing day) at 10:07.
fn t0() -> chrono::DateTime<chrono::Local> {
    use chrono::TimeZone;
    chrono::Local.with_ymd_and_hms(2026, 10, 9, 10, 7, 0).unwrap()
}

fn now() -> chrono::DateTime<chrono::Local> {
    crate::clock::now()
}

/// An RFC 3339 stamp as an instant, to compare against exact times.
fn at(stamp: &str) -> chrono::DateTime<chrono::Local> {
    chrono::DateTime::parse_from_rfc3339(stamp)
        .unwrap()
        .with_timezone(&chrono::Local)
}

impl Drop for Harness {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.app.state::<AppState>().path);
    }
}

impl Harness {
    // The day started at 10:00; the clock is at 10:07.
    fn new() -> Self {
        let h = Self::without_day();
        h.app
            .state::<AppState>()
            .store
            .lock()
            .unwrap()
            .start_day(now() - chrono::Duration::minutes(7));
        h
    }

    /// Moves the pinned clock on.
    fn advance(&self, by: chrono::Duration) {
        crate::clock::set(Some(now() + by));
    }

    fn set_min(&self, secs: u64) {
        self.app
            .state::<crate::settings::SettingsState>()
            .settings
            .lock()
            .unwrap()
            .min_segment_secs = secs;
    }

    fn without_day() -> Self {
        let clock = crate::clock::pin(t0());
        let app = mock_builder().build(mock_context(noop_assets())).unwrap();
        let path = std::env::temp_dir().join(format!("task-tracker-test-{}.json", uuid::Uuid::new_v4()));
        app.manage(AppState {
            store: Mutex::new(Store::default().migrated()),
            path,
        });
        app.manage(TimerState(Mutex::new(None)));
        // The minimum segment is off here (the many tests that switch tasks at once expect the old
        // behaviour); the tests of the rule turn it on with `set_min`.
        let (settings, _) = crate::settings::SettingsState::load(None);
        settings.settings.lock().unwrap().min_segment_secs = 0;
        app.manage(settings);
        app.manage(crate::oops::OopsState(Mutex::new(Vec::new())));
        let events = Arc::new(Mutex::new(Vec::new()));
        for name in EVENTS {
            let events = events.clone();
            app.listen_any(name, move |_| events.lock().unwrap().push(name.to_string()));
        }
        Harness {
            app,
            events,
            _clock: clock,
        }
    }

    fn add_task(&self, title: &str, duration: f64) -> Task {
        let new = NewTask {
            title: title.into(),
            date: None,
            duration,
            status: TaskStatus::Todo,
            tag_ids: vec![],
        };
        self.app
            .state::<AppState>()
            .store
            .lock()
            .unwrap()
            .create_task(new)
    }

    fn timer(&self) -> Option<Timer> {
        self.app.state::<TimerState>().get().unwrap()
    }

    fn set_elapsed(&self, secs: u64) {
        self.app
            .state::<TimerState>()
            .0
            .lock()
            .unwrap()
            .as_mut()
            .unwrap()
            .elapsed_secs = secs;
    }

    fn tasks(&self) -> Vec<Task> {
        self.app.state::<AppState>().store.lock().unwrap().tasks.clone()
    }

    fn task(&self, id: &str) -> Option<Task> {
        self.tasks().into_iter().find(|t| t.id == id)
    }

    fn breaks(&self) -> Vec<Task> {
        self.tasks().into_iter().filter(|t| t.title == "Break").collect()
    }

    fn day_frozen(&self) -> bool {
        let state = self.app.state::<AppState>();
        let store = state.store.lock().unwrap();
        store.day(&today_key()).unwrap().frozen_since.is_some()
    }

    fn saved_timer_task(&self) -> Option<String> {
        self.app
            .state::<AppState>()
            .store
            .lock()
            .unwrap()
            .timer
            .as_ref()
            .map(|t| t.task_id.clone())
    }

    fn take_events(&self) -> Vec<String> {
        std::mem::take(&mut *self.events.lock().unwrap())
    }

    fn start(&self, id: &str, elapsed: Option<u64>) {
        start_timer_with(self.app.handle(), id.to_string(), elapsed).unwrap();
    }

    fn pause(&self) {
        pause_timer_with(self.app.handle()).unwrap();
    }

    fn resume(&self) {
        resume_timer_with(self.app.handle()).unwrap();
    }

    fn stop_day(&self) {
        stop_day_with(self.app.handle()).unwrap();
    }

    fn start_day(&self) {
        start_day_with(self.app.handle()).unwrap();
    }

    fn delete_timer_of(&self, id: &str) {
        apply(self.app.handle(), |c| Ok(end_timer_of_deleted(c, id))).unwrap();
    }
}

fn count(events: &[String], name: &str) -> usize {
    events.iter().filter(|e| *e == name).count()
}

/// An interrupted tracking of a 1 h task: saved with 1800 s elapsed, 2 h ago.
fn interrupted(h: &Harness) -> Task {
    let task = h.add_task("Work", 1.0);
    let t0 = now() - chrono::Duration::hours(2);
    let mut timer = Timer::new(task.id.clone(), 3600, 1800);
    timer.elapsed_secs = 1800;
    let state = h.app.state::<AppState>();
    let mut store = state.store.lock().unwrap();
    store.timer = Some(SavedTimer::capture(&timer, t0));
    drop(store);
    h.app
        .state::<crate::oops::OopsState>()
        .0
        .lock()
        .unwrap()
        .push(crate::oops::Oops::InterruptedTracking {
            task_id: task.id.clone(),
            title: "Work".into(),
            stopped_at: t0.to_rfc3339(),
            elapsed_secs: 1800,
        });
    task
}

fn oops_left(h: &Harness) -> usize {
    h.app.state::<crate::oops::OopsState>().0.lock().unwrap().len()
}

#[test]
fn ending_an_interrupted_tracking_credits_the_saved_time() {
    let h = Harness::new();
    let task = interrupted(&h);
    resolve_interrupted_with(h.app.handle(), false).unwrap();
    assert_eq!(h.task(&task.id).unwrap().duration, 0.5);
    assert!(h.timer().is_none());
    assert_eq!(h.saved_timer_task(), None);
    assert_eq!(oops_left(&h), 0);
}

#[test]
fn extending_an_interrupted_tracking_counts_the_time_away() {
    let h = Harness::new();
    let task = interrupted(&h);
    resolve_interrupted_with(h.app.handle(), true).unwrap();
    let t = h.timer().unwrap();
    assert_eq!(t.task_id, task.id);
    assert!((t.elapsed_secs as i64 - (1800 + 7200)).abs() <= 5);
    assert!(!h.day_frozen());
    assert_eq!(oops_left(&h), 0);
}

#[test]
fn starting_a_task_starts_the_day_and_the_timer() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    let timer = h.timer().unwrap();
    assert_eq!(
        (
            timer.task_id.as_str(),
            timer.planned_secs,
            timer.elapsed_secs,
            timer.is_break
        ),
        (task.id.as_str(), 3600, 0, false)
    );
    assert!(!h.day_frozen());
    assert_eq!(h.saved_timer_task(), Some(task.id.clone()));
    assert!(h.task(&task.id).unwrap().date.is_some());
    let events = h.take_events();
    assert!(count(&events, "day-changed") >= 1);
    assert_eq!(count(&events, "task-updated"), 1);
    assert_eq!(count(&events, "timer-tick"), 1);
}

#[test]
fn a_day_stopped_and_started_again_at_once_leaves_the_task_one_stretch() {
    let h = Harness::new();
    let secs = chrono::Duration::seconds;
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.advance(secs(600));
    h.set_elapsed(600);
    h.stop_day();
    // The day starts again a second later (on a break), the task two seconds after that; the
    // break's timer ticked once in between.
    h.advance(secs(1));
    h.start_day();
    h.advance(secs(2));
    h.set_elapsed(1);
    h.start(&task.id, None);
    assert_eq!(h.timer().unwrap().elapsed_secs, 601);
    // Ten more minutes on the clock, of which the timer missed two seconds (a restart of the app).
    h.advance(secs(600));
    h.set_elapsed(601 + 598);
    h.stop_day();
    let t = h.task(&task.id).unwrap();
    // One stretch from the first start to the last stop, and the seconds in between count.
    assert_eq!(t.stretches.len(), 1);
    assert_eq!(t.stretches[0].secs(), 1203);
    assert_eq!(t.tracked_secs, 1203);
    assert!(h.breaks().is_empty());
}

#[test]
fn pause_starts_a_break_on_a_live_break_task_and_resume_returns_to_the_task() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.set_elapsed(20 * 60);
    h.take_events();

    h.pause();
    let brk = h.timer().unwrap();
    assert!(brk.is_break);
    assert_eq!(brk.resume_task_id.as_deref(), Some(task.id.as_str()));
    let breaks = h.breaks();
    assert_eq!(breaks.len(), 1);
    assert_eq!(
        (brk.task_id.as_str(), breaks[0].status),
        (breaks[0].id.as_str(), TaskStatus::InProgress)
    );
    let credited = h.task(&task.id).unwrap();
    assert_eq!((credited.duration, credited.tracked), (1200.0 / 3600.0, true));
    assert!(!h.day_frozen());
    let events = h.take_events();
    assert_eq!(count(&events, "task-created"), 1);
    assert_eq!(count(&events, "task-updated"), 1);
    assert_eq!(count(&events, "tags-changed"), 0);

    // a pause during a break does nothing
    h.pause();
    assert_eq!(h.breaks().len(), 1);
    assert!(h.take_events().is_empty());

    h.set_elapsed(20 * 60);
    h.resume();
    let timer = h.timer().unwrap();
    assert_eq!(
        (timer.task_id.as_str(), timer.is_break),
        (task.id.as_str(), false)
    );
    let done = h.task(&breaks[0].id).unwrap();
    assert_eq!((done.status, done.duration), (TaskStatus::Done, 1200.0 / 3600.0));
    assert!(!h.day_frozen());
    // a tracked task continues from its exact time (20:00); a 20:00 break keeps all its time
    assert_eq!((timer.elapsed_secs, timer.planned_secs), (1200, 2100));
    let events = h.take_events();
    assert_eq!(count(&events, "task-updated"), 2);
    assert_eq!(count(&events, "task-deleted"), 0);
}

#[test]
fn pausing_a_task_emits_no_tags_changed_and_leaves_the_tags_alone() {
    let h = Harness::new();
    let tags_before = h.app.state::<AppState>().store.lock().unwrap().tags.clone();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.set_elapsed(20 * 60);
    h.take_events();

    h.pause();
    assert!(h.timer().unwrap().is_break);
    assert_eq!(count(&h.take_events(), "tags-changed"), 0);
    assert_eq!(h.app.state::<AppState>().store.lock().unwrap().tags, tags_before);
}

#[test]
fn resuming_a_break_under_seven_and_a_half_minutes_moves_its_time_to_the_task_and_is_deleted() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.pause();
    let break_id = h.timer().unwrap().task_id;
    h.set_elapsed(60);
    h.take_events();
    h.resume();
    // the emptied break is deleted; the task is 1:00 further on
    assert!(h.task(&break_id).is_none());
    let timer = h.timer().unwrap();
    assert_eq!(
        (timer.task_id.as_str(), timer.elapsed_secs),
        (task.id.as_str(), 60)
    );
    assert_eq!(count(&h.take_events(), "task-deleted"), 1);
}

#[test]
fn starting_a_task_from_a_short_break_deletes_the_break_and_no_timer_refers_to_it() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    let b = h.add_task("B", 0.5);
    h.start(&a.id, None);
    h.pause();
    let break_id = h.timer().unwrap().task_id;
    h.set_elapsed(5 * 60);
    h.take_events();
    h.start(&b.id, None);
    assert!(h.task(&break_id).is_none());
    assert_eq!(count(&h.take_events(), "task-deleted"), 1);
    let timer = h.timer().unwrap();
    assert_eq!(
        (timer.task_id.as_str(), timer.elapsed_secs, timer.resume_task_id),
        (b.id.as_str(), 300, None)
    );
    assert_eq!(h.saved_timer_task(), Some(b.id));
}

#[test]
fn starting_a_break_tagged_task_times_it_as_a_break_and_resume_returns_to_the_previous_task() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    h.start(&a.id, None);
    h.set_elapsed(10 * 60);
    // a Done Break card with 20 minutes, as left by an earlier break
    let old = h.add_task("Break", 0.0);
    {
        let state = h.app.state::<AppState>();
        let mut store = state.store.lock().unwrap();
        let tag = store.ensure_break_tag();
        let t = store.tasks.iter_mut().find(|t| t.id == old.id).unwrap();
        t.tag_ids = vec![tag];
        t.status = TaskStatus::Done;
        t.tracked = true;
        t.tracked_secs = 20 * 60;
    }
    h.take_events();
    h.start(&old.id, None);
    let timer = h.timer().unwrap();
    assert_eq!(
        (
            timer.task_id.as_str(),
            timer.is_break,
            timer.elapsed_secs,
            timer.planned_secs
        ),
        (old.id.as_str(), true, 20 * 60, 0)
    );
    assert_eq!(timer.resume_task_id.as_deref(), Some(a.id.as_str()));
    assert_eq!(h.task(&old.id).unwrap().status, TaskStatus::InProgress);
    let a_task = h.task(&a.id).unwrap();
    assert_eq!(a_task.tracked_secs, 10 * 60);
    assert!(h.take_events().iter().all(|e| e != "task-created"));

    h.set_elapsed(30 * 60);
    h.resume();
    let timer = h.timer().unwrap();
    assert_eq!((timer.task_id.as_str(), timer.is_break), (a.id.as_str(), false));
    let brk = h.task(&old.id).unwrap();
    assert_eq!((brk.tracked_secs, brk.status), (30 * 60, TaskStatus::Done));
}

#[test]
fn a_break_tagged_task_as_the_first_start_has_nothing_to_resume() {
    let h = Harness::without_day();
    {
        let state = h.app.state::<AppState>();
        state.store.lock().unwrap().start_day(now());
    }
    let brk = {
        let state = h.app.state::<AppState>();
        let mut store = state.store.lock().unwrap();
        let tag = store.ensure_break_tag();
        store.create_task(NewTask {
            title: "Break".into(),
            date: None,
            duration: 0.0,
            status: TaskStatus::Done,
            tag_ids: vec![tag],
        })
    };
    h.start(&brk.id, None);
    let timer = h.timer().unwrap();
    assert_eq!(
        (timer.is_break, timer.resume_task_id.clone(), timer.elapsed_secs),
        (true, None, 0)
    );
    assert_eq!(h.task(&brk.id).unwrap().tracked_secs, 0);
    // nothing to resume: the break keeps running
    h.resume();
    assert!(h.timer().unwrap().is_break);
}

#[test]
fn starting_a_task_from_a_longer_break_leaves_the_break_its_time() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    let b = h.add_task("B", 1.0);
    h.start(&a.id, None);
    h.pause();
    let break_id = h.timer().unwrap().task_id;
    h.set_elapsed(8 * 60);
    h.start(&b.id, None);
    assert_eq!(h.task(&break_id).unwrap().tracked_secs, 8 * 60);
    assert_eq!(h.timer().unwrap().elapsed_secs, 0);
}

#[test]
fn switching_straight_to_another_task_credits_the_first_and_creates_no_break_task() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    let b = h.add_task("B", 0.5);
    h.start(&a.id, None);
    h.set_elapsed(30 * 60);
    h.take_events();

    h.start(&b.id, None);
    let timer = h.timer().unwrap();
    assert_eq!(
        (timer.task_id.as_str(), timer.planned_secs, timer.is_break),
        (b.id.as_str(), 1800, false)
    );
    let a = h.task(&a.id).unwrap();
    assert_eq!((a.duration, a.tracked), (0.5, true));
    assert!(h.breaks().is_empty());
    assert!(!h.day_frozen());
    let events = h.take_events();
    assert_eq!(count(&events, "task-created"), 0);
    // the credited task, and the new one getting today's date
    assert_eq!(count(&events, "task-updated"), 2);

    // starting the task that is already tracked changes nothing
    h.start(&b.id, None);
    assert!(h.take_events().is_empty());
}

#[test]
fn switching_from_a_break_to_a_task_ends_the_break() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    let b = h.add_task("B", 1.0);
    h.start(&a.id, None);
    h.pause();
    let break_id = h.timer().unwrap().task_id;
    h.set_elapsed(20 * 60);
    h.start(&b.id, None);
    assert_eq!(h.timer().unwrap().task_id, b.id);
    assert_eq!(h.task(&break_id).unwrap().status, TaskStatus::Done);
    assert!(!h.day_frozen());
}

#[test]
fn a_back_dated_start_begins_with_the_given_time_and_is_not_credited_to_the_previous_task() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    let b = h.add_task("B", 1.0);
    h.start(&a.id, None);
    h.set_elapsed(40 * 60);
    h.start(&b.id, Some(30 * 60));
    let timer = h.timer().unwrap();
    assert_eq!(
        (timer.task_id.as_str(), timer.elapsed_secs, timer.planned_secs),
        (b.id.as_str(), 1800, 3600)
    );
    // only the 10 minutes before the back-dated time go to A
    assert_eq!(h.task(&a.id).unwrap().duration, 600.0 / 3600.0);
    assert!(h.breaks().is_empty());
}

#[test]
fn a_back_dated_start_of_a_task_without_a_duration_plans_twenty_five_minutes() {
    let h = Harness::new();
    let task = h.add_task("Write", 0.0);
    h.start(&task.id, Some(5 * 60));
    let timer = h.timer().unwrap();
    assert_eq!((timer.elapsed_secs, timer.planned_secs), (300, 1500));
}

#[test]
fn deleting_the_tracked_task_starts_a_break_with_nothing_to_return_to() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.set_elapsed(20 * 60);
    h.take_events();

    h.delete_timer_of(&task.id);
    let brk = h.timer().unwrap();
    assert!(brk.is_break);
    assert_eq!(brk.resume_task_id, None);
    // the break takes over the time tracked on the deleted task
    assert_eq!(brk.elapsed_secs, 20 * 60);
    assert_eq!(h.breaks().len(), 1);
    assert_eq!(brk.task_id, h.breaks()[0].id);
    assert!(!h.day_frozen());
    let events = h.take_events();
    assert_eq!(count(&events, "task-created"), 1);
    // the task about to be deleted is not credited
    assert_eq!(count(&events, "task-updated"), 0);

    // resuming does nothing: the break has no task to go back to and keeps running
    h.set_elapsed(20 * 60 + 7);
    h.take_events();
    h.resume();
    let still = h.timer().unwrap();
    assert!(still.is_break && still.resume_task_id.is_none());
    assert_eq!(still.task_id, brk.task_id);
    assert!(!h.day_frozen());
    assert!(h.take_events().is_empty());
    // only starting another task ends it
    assert_eq!(h.breaks()[0].status, TaskStatus::InProgress);
}

#[test]
fn deleting_the_break_task_of_a_break_ends_the_timer_and_leaves_the_day_running() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.pause();
    let break_id = h.timer().unwrap().task_id;
    h.delete_timer_of(&break_id);
    assert_eq!(h.timer(), None);
    assert!(!h.day_frozen());
}

#[test]
fn importing_data_without_the_tracked_task_ends_the_timer() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.take_events();
    h.app.state::<AppState>().store.lock().unwrap().tasks.clear();
    apply(h.app.handle(), |c| {
        end_timer_without_task(c);
        Ok(())
    })
    .unwrap();
    assert_eq!(h.timer(), None);
    assert_eq!(h.saved_timer_task(), None);
    assert!(h.take_events().contains(&"timer-tick".to_string()));
}

#[test]
fn importing_data_with_the_tracked_task_keeps_the_timer() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.take_events();
    apply(h.app.handle(), |c| {
        end_timer_without_task(c);
        Ok(())
    })
    .unwrap();
    assert_eq!(h.timer().unwrap().task_id, task.id);
    assert!(h.take_events().is_empty());
}

#[test]
fn importing_text_replaces_the_tasks_keeps_the_break_tag_and_ends_a_timer_without_its_task() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.take_events();
    let mut other = Store::default().migrated();
    let imported = other.create_task(NewTask {
        title: "Read".into(),
        date: None,
        duration: 1.0,
        status: TaskStatus::Todo,
        tag_ids: vec![],
    });
    let text = other.to_json().unwrap();
    import_text(h.app.handle(), &text).unwrap();
    assert_eq!(h.tasks(), [imported]);
    let tags = h.app.state::<AppState>().store.lock().unwrap().tags.clone();
    assert!(tags.iter().any(|t| t.name == "Break" && !t.track));
    assert_eq!(h.timer(), None);
    let events = h.take_events();
    assert!(events.contains(&"tags-changed".to_string()));
    assert!(events.contains(&"timer-tick".to_string()));
}

#[test]
fn importing_invalid_text_changes_nothing() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.take_events();
    let (tasks, timer) = (h.tasks(), h.timer());
    let err = import_text(h.app.handle(), "{ not json").unwrap_err();
    assert!(err.starts_with("not a valid Task Tracker file"), "{err}");
    assert_eq!(h.tasks(), tasks);
    assert_eq!(h.timer(), timer);
    assert_eq!(h.tasks()[0].id, task.id);
    assert!(h.take_events().is_empty());
}

#[test]
fn deleting_a_task_that_is_not_tracked_leaves_the_timer_alone() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    let other = h.add_task("Other", 1.0);
    h.start(&task.id, None);
    h.take_events();
    h.delete_timer_of(&other.id);
    assert_eq!(h.timer().unwrap().task_id, task.id);
    assert!(h.take_events().is_empty());
}

#[test]
fn placing_a_task_that_reaches_now_starts_the_day() {
    let h = Harness::without_day();
    let task = h.add_task("Write", 1.0);
    h.take_events();
    let from = (now() - chrono::Duration::minutes(7)).to_rfc3339();
    let logged = Arc::new(Mutex::new(Vec::<String>::new()));
    let sink = logged.clone();
    h.app.listen_any("log-added", move |e| {
        sink.lock().unwrap().push(e.payload().to_string())
    });
    crate::timeline::place_task_with(h.app.handle(), task.id.clone(), from).unwrap();
    assert!(logged
        .lock()
        .unwrap()
        .iter()
        .any(|l| l.contains("started time tracking")));
    assert!(h
        .app
        .state::<AppState>()
        .store
        .lock()
        .unwrap()
        .day(&today_key())
        .is_some());
    assert!(count(&h.take_events(), "day-changed") >= 1);
}

#[test]
fn starting_the_day_times_a_break_and_stopping_it_ends_everything_without_a_break() {
    let h = Harness::without_day();
    // stopping a day that does not exist does nothing
    h.stop_day();
    assert_eq!(h.timer(), None);

    h.start_day();
    let brk = h.timer().unwrap();
    assert!(brk.is_break);
    assert_eq!(brk.resume_task_id, None);
    assert_eq!(h.breaks().len(), 1);
    assert!(!h.day_frozen());

    // starting a running day again does nothing
    h.start_day();
    assert_eq!(h.breaks().len(), 1);

    // stop: the break keeps its time, nothing is timed, no new break
    h.set_elapsed(20 * 60);
    h.take_events();
    h.stop_day();
    assert_eq!(h.timer(), None);
    assert_eq!(h.saved_timer_task(), None);
    assert!(h.day_frozen());
    assert_eq!(h.breaks().len(), 1);
    assert_eq!(h.breaks()[0].status, TaskStatus::Done);
    assert_eq!(h.breaks()[0].tracked_secs, 20 * 60);
    assert_eq!(count(&h.take_events(), "task-created"), 0);

    // stopping a stopped day does nothing
    h.stop_day();
    assert_eq!(h.breaks().len(), 1);

    // start again: the same day continues and a new break is timed
    h.start_day();
    assert!(!h.day_frozen());
    assert!(h.timer().unwrap().is_break);
    assert_eq!(h.breaks().len(), 2);
}

#[test]
fn stopping_the_day_credits_the_tracked_task_and_creates_no_break() {
    let h = Harness::new();
    let task = h.add_task("Write", 0.5);
    h.start(&task.id, None);
    h.set_elapsed(10 * 60);
    h.stop_day();
    assert_eq!(h.timer(), None);
    assert!(h.day_frozen());
    assert!(h.breaks().is_empty());
    let t = h.task(&task.id).unwrap();
    assert!(t.tracked);
    assert_eq!(t.tracked_secs, 600);

    // starting a task starts the day again
    h.start(&task.id, None);
    assert!(!h.day_frozen());
}

#[test]
fn stopping_the_day_during_a_break_leaves_it_stopped_and_a_task_resumes_it() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.pause();
    h.set_elapsed(20 * 60);
    h.stop_day();
    assert!(h.day_frozen());
    assert_eq!(h.timer(), None);
    // a break ending into a task resumes the stopped day
    h.start(&task.id, None);
    assert!(!h.day_frozen());
    h.pause();
    h.stop_day();
    h.start(&task.id, None);
    assert!(!h.day_frozen() && h.timer().unwrap().task_id == task.id);
}

#[test]
fn a_break_ending_into_a_task_resumes_a_day_halted_by_an_old_file() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.pause();
    // an older version froze the day while it paused, with the break saved
    h.app.state::<AppState>().store.lock().unwrap().stop_day(now());
    assert!(h.day_frozen());
    h.resume();
    assert!(!h.day_frozen());
    assert_eq!(h.timer().unwrap().task_id, task.id);
}

#[test]
fn announce_emits_each_kind_of_change_in_a_fixed_order() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    let changes = Changes {
        // listed against the order they are emitted in
        timer: true,
        day: true,
        reload_all: true,
        order: Some(vec![task.id.clone()]),
        created: vec![task.clone()],
        deleted: vec![task.id.clone()],
        updated: vec![task.clone()],
        logs: vec!["done".into()],
        ..Changes::default()
    };
    announce(h.app.handle(), changes).unwrap();
    assert_eq!(
        h.take_events(),
        [
            "task-updated",
            "task-deleted",
            "task-created",
            "tasks-reordered",
            "tags-changed",
            "log-added",
            "day-changed",
            "timer-tick"
        ]
    );
}

#[test]
fn an_empty_changes_emits_nothing_and_a_tag_change_only_tags_changed() {
    let h = Harness::new();
    announce(h.app.handle(), Changes::default()).unwrap();
    assert!(h.take_events().is_empty());
    announce(
        h.app.handle(),
        Changes {
            tags: true,
            ..Changes::default()
        },
    )
    .unwrap();
    assert_eq!(h.take_events(), ["tags-changed"]);
}

#[test]
fn a_replacement_task_is_created_after_the_removed_one_is_deleted_and_before_the_timer_tick() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    let other = h.add_task("Other", 1.0);
    let changes = Changes {
        created: vec![other],
        deleted: vec![task.id],
        timer: true,
        ..Changes::default()
    };
    announce(h.app.handle(), changes).unwrap();
    assert_eq!(h.take_events(), ["task-deleted", "task-created", "timer-tick"]);
}

#[test]
fn an_action_saves_the_timer_with_the_store_and_announces_once() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.take_events();
    h.set_elapsed(20 * 60);
    h.pause();
    // the break task is created before the tick that names it; one day-changed, one tick
    let events = h.take_events();
    let pos = |name: &str| events.iter().position(|e| e == name).unwrap();
    assert!(pos("task-created") < pos("timer-tick"));
    assert_eq!(
        (count(&events, "day-changed"), count(&events, "timer-tick")),
        (1, 1)
    );
    assert_eq!(h.saved_timer_task(), Some(h.timer().unwrap().task_id));
}

// ---- stretches (the clock is pinned: ends are exactly "now", lengths are exact) ----

fn ends_now(s: &crate::store::Stretch) -> bool {
    at(&s.end) == now()
}

fn assert_disjoint(h: &Harness) {
    h.app
        .state::<AppState>()
        .store
        .lock()
        .unwrap()
        .assert_stretches_disjoint();
}

#[test]
fn pausing_records_the_tasks_stretch_and_a_break_gets_its_own_when_it_ends() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    let b = h.add_task("B", 1.0);
    h.start(&a.id, None);
    h.set_elapsed(10 * 60);
    h.pause();
    let a_task = h.task(&a.id).unwrap();
    assert_eq!(a_task.stretches.len(), 1);
    assert_eq!(a_task.stretches[0].secs(), 600);
    assert!(ends_now(&a_task.stretches[0]));
    // a long break, ended by starting B
    let brk = h.timer().unwrap().task_id;
    h.set_elapsed(20 * 60);
    h.start(&b.id, None);
    let brk = h.task(&brk).unwrap();
    assert_eq!(brk.stretches.len(), 1);
    assert_eq!(brk.stretches[0].secs(), 1200);
    assert!(ends_now(&brk.stretches[0]));
    // B, then switching back to A
    h.set_elapsed(5 * 60);
    h.start(&a.id, None);
    let b_task = h.task(&b.id).unwrap();
    assert_eq!((b_task.stretches.len(), b_task.stretches[0].secs()), (1, 300));
    // stopping the day credits A's second stretch (it continued from 600 s)
    h.set_elapsed(600 + 120);
    h.stop_day();
    let a_task = h.task(&a.id).unwrap();
    assert_eq!(a_task.tracked_secs, 720);
    assert!(a_task.stretch_secs() <= 720);
    assert!(ends_now(a_task.stretches.last().unwrap()));
}

#[test]
fn stopping_the_day_during_a_break_records_the_breaks_stretch() {
    let h = Harness::without_day();
    h.start_day();
    h.advance(chrono::Duration::minutes(15));
    h.set_elapsed(15 * 60);
    h.stop_day();
    let brk = &h.breaks()[0];
    assert_eq!(brk.stretches.len(), 1);
    assert_eq!(brk.stretches[0].secs(), 900);
    assert!(ends_now(&brk.stretches[0]));
}

#[test]
fn resuming_after_a_short_break_gives_the_task_one_stretch_across_the_break() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    h.start(&a.id, None);
    h.set_elapsed(10 * 60);
    h.pause();
    h.set_elapsed(3 * 60);
    h.resume();
    // the break's 180 s are on A now: 600 + 180 elapsed, and no break task is left
    assert_eq!(h.timer().unwrap().elapsed_secs, 780);
    assert!(h.breaks().is_empty());
    h.set_elapsed(780 + 60);
    h.pause();
    let a_task = h.task(&a.id).unwrap();
    assert_eq!(a_task.tracked_secs, 840);
    // the pause credited 840 - 600 = 240 s more, ending now, joining or following the first stretch
    assert!(ends_now(a_task.stretches.last().unwrap()));
    assert!(a_task.stretch_secs() <= 840);
    assert_disjoint(&h);
}

#[test]
fn a_back_dated_start_ends_the_previous_stretch_where_the_new_one_begins() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    let b = h.add_task("B", 1.0);
    h.start(&a.id, None);
    h.set_elapsed(40 * 60);
    h.start(&b.id, Some(30 * 60));
    let a_task = h.task(&a.id).unwrap();
    assert_eq!(a_task.stretches[0].secs(), 600);
    assert_eq!(
        at(&a_task.stretches[0].end),
        now() - chrono::Duration::minutes(30)
    );
    assert_eq!(
        at(&a_task.stretches[0].start),
        now() - chrono::Duration::minutes(40)
    );
}

#[test]
fn a_back_dated_start_shortens_the_break_before_it_and_ends_the_break_where_the_task_begins() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    h.start(&a.id, None);
    h.pause();
    let brk = h.timer().unwrap().task_id;
    h.set_elapsed(20 * 60);
    let b = h.add_task("B", 1.0);
    h.start(&b.id, Some(5 * 60));
    // the break keeps 20 - 5 = 15 minutes, and B has the 5 back-dated minutes
    assert_eq!(h.task(&brk).unwrap().tracked_secs, 15 * 60);
    assert_eq!(h.timer().unwrap().elapsed_secs, 5 * 60);
    h.pause();
    let brk = h.task(&brk).unwrap();
    let b_task = h.task(&b.id).unwrap();
    assert_eq!(
        (brk.stretches[0].secs(), b_task.stretches[0].secs()),
        (15 * 60, 5 * 60)
    );
    assert_eq!(at(&brk.stretches[0].end), at(&b_task.stretches[0].start));
    assert_eq!(at(&b_task.stretches[0].end), now());
    assert_disjoint(&h);
}

#[test]
fn a_back_dated_start_over_a_nine_minute_break_makes_it_short_and_hands_it_over() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    h.start(&a.id, None);
    h.pause();
    h.set_elapsed(9 * 60);
    let b = h.add_task("B", 1.0);
    h.start(&b.id, Some(5 * 60));
    // 9 - 5 = 4 minutes: a short break, removed; its 4 minutes plus the 5 back-dated ones are B's
    assert!(h.breaks().is_empty());
    assert_eq!(h.timer().unwrap().elapsed_secs, 9 * 60);
    h.pause();
    let b_task = h.task(&b.id).unwrap();
    assert_eq!(b_task.tracked_secs, 9 * 60);
    assert_eq!(b_task.stretches[0].secs(), 9 * 60);
    assert_disjoint(&h);
}

#[test]
fn a_back_dated_start_longer_than_the_break_removes_it_and_leaves_the_task_before_it_alone() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    let b = h.add_task("B", 1.0);
    h.start(&a.id, None);
    h.set_elapsed(20 * 60);
    h.pause();
    let a_before = h.task(&a.id).unwrap();
    h.set_elapsed(10 * 60);
    h.start(&b.id, Some(15 * 60));
    // the 10-minute break is used up by the 15 back-dated minutes: it is removed, B keeps the rest
    assert!(h.breaks().is_empty());
    assert_eq!(h.timer().unwrap().elapsed_secs, 15 * 60);
    let a_after = h.task(&a.id).unwrap();
    assert_eq!(a_after.tracked_secs, a_before.tracked_secs);
    assert_eq!(a_after.stretches.len(), a_before.stretches.len());
    assert_eq!(a_after.stretches[0].end, a_before.stretches[0].end);
}

#[test]
fn a_break_tagged_card_timed_again_gets_a_second_stretch() {
    let h = Harness::without_day();
    h.start_day();
    h.set_elapsed(10 * 60);
    h.stop_day();
    let brk = h.breaks()[0].clone();
    h.start(&brk.id, None);
    assert_eq!(h.timer().unwrap().elapsed_secs, 600);
    h.set_elapsed(600 + 120);
    h.stop_day();
    let brk = h.task(&brk.id).unwrap();
    assert_eq!(brk.tracked_secs, 720);
    assert!(brk.stretch_secs() <= 720);
    assert!(ends_now(brk.stretches.last().unwrap()));
}

#[test]
fn deleting_the_tracked_task_hands_its_stretches_to_the_break() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    let b = h.add_task("B", 1.0);
    h.start(&a.id, None);
    h.set_elapsed(10 * 60);
    h.start(&b.id, None);
    h.pause();
    h.resume();
    h.set_elapsed(5 * 60);
    h.delete_timer_of(&b.id);
    let brk = h
        .breaks()
        .into_iter()
        .find(|t| t.tracked_secs == 300)
        .expect("break with B's time");
    assert_eq!(brk.stretches.len(), 1);
    assert_eq!(brk.stretches[0].secs(), 300);
    assert!(ends_now(&brk.stretches[0]));
}

#[test]
fn deleting_the_task_a_break_would_return_to_clears_the_stale_resume_id() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    h.start(&a.id, None);
    h.set_elapsed(10 * 60);
    h.pause();
    assert_eq!(h.timer().unwrap().resume_task_id.as_deref(), Some(a.id.as_str()));
    h.delete_timer_of(&a.id);
    let t = h.timer().unwrap();
    assert!(t.is_break && t.resume_task_id.is_none());
    // resuming now does nothing
    h.resume();
    assert!(h.timer().unwrap().is_break);
}

#[test]
fn an_interrupted_tracking_ends_at_the_crash_or_is_extended_to_now() {
    let h = Harness::new();
    let task = interrupted(&h); // saved 2 h ago with 1800 s on it
    resolve_interrupted_with(h.app.handle(), false).unwrap();
    let t = h.task(&task.id).unwrap();
    assert_eq!(t.stretches.len(), 1);
    assert_eq!(t.stretches[0].secs(), 1800);
    let crash = now() - chrono::Duration::hours(2);
    let end = chrono::DateTime::parse_from_rfc3339(&t.stretches[0].end).unwrap();
    assert!((crash.fixed_offset() - end).num_seconds().abs() <= 5);

    // extended: the timer runs on from 1800 + 7200 s, credited later up to now
    let h = Harness::new();
    let task = interrupted(&h);
    resolve_interrupted_with(h.app.handle(), true).unwrap();
    h.pause();
    let t = h.task(&task.id).unwrap();
    assert_eq!(t.stretches.len(), 1);
    assert_eq!(t.stretches[0].secs(), 9000);
    assert!(ends_now(&t.stretches[0]));
}

#[test]
fn resizing_a_stretch_updates_the_task_and_announces_it() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    let b = h.add_task("B", 1.0);
    h.start(&a.id, None);
    h.set_elapsed(10 * 60);
    h.start(&b.id, None);
    let start = h.task(&a.id).unwrap().stretches[0].start.clone();
    h.take_events();
    let to = (now() - chrono::Duration::minutes(2)).to_rfc3339();
    crate::timeline::resize_stretch_with(
        h.app.handle(),
        crate::timeline::StretchRef {
            task_id: a.id.clone(),
            stretch_start: start,
        },
        crate::timeline::Edge::End,
        to,
        true,
    )
    .unwrap();
    let t = h.task(&a.id).unwrap();
    assert_eq!(t.tracked_secs, 600 - 2 * 60);
    assert!(h.take_events().contains(&"task-updated".to_string()));
    assert_disjoint(&h);
}

// ---- the minimum segment ----

#[test]
fn a_short_session_goes_to_the_task_switched_to() {
    let h = Harness::new();
    h.set_min(60);
    let a = h.add_task("A", 0.0);
    let b = h.add_task("B", 0.0);
    let started = now();
    let logs = Arc::new(Mutex::new(String::new()));
    let sink = logs.clone();
    h.app
        .listen_any("log-added", move |e| sink.lock().unwrap().push_str(e.payload()));
    h.start(&a.id, None);
    h.advance(chrono::Duration::seconds(30));
    h.set_elapsed(30);
    h.start(&b.id, None);
    let a_now = h.task(&a.id).unwrap();
    assert_eq!(
        (a_now.tracked, a_now.tracked_secs, a_now.duration),
        (false, 0, 0.0)
    );
    assert!(a_now.stretches.is_empty());
    let t = h.timer().unwrap();
    assert_eq!((t.task_id.as_str(), t.elapsed_secs), (b.id.as_str(), 30));
    h.advance(chrono::Duration::seconds(45));
    h.set_elapsed(75);
    h.pause();
    let b_now = h.task(&b.id).unwrap();
    assert_eq!(b_now.tracked_secs, 75);
    assert_eq!(b_now.stretches.len(), 1);
    assert_eq!(at(&b_now.stretches[0].start), started);
    assert_disjoint(&h);
    let logs = logs.lock().unwrap().clone();
    assert!(
        logs.contains(r#"\"A\" was tracked for 30 s, under the minimum: the time goes to \"B\""#),
        "{logs}"
    );
}

#[test]
fn a_micro_session_keeps_the_earlier_long_one_and_goes_to_the_next_task() {
    let h = Harness::new();
    h.set_min(60);
    let a = h.add_task("A", 0.0);
    let b = h.add_task("B", 0.0);
    h.start(&a.id, None);
    h.advance(chrono::Duration::hours(1));
    h.set_elapsed(3600);
    h.start(&b.id, None);
    h.advance(chrono::Duration::hours(1));
    h.set_elapsed(3600);
    h.start(&a.id, None);
    assert_eq!(h.timer().unwrap().elapsed_secs, 3600);
    h.advance(chrono::Duration::seconds(10));
    h.set_elapsed(3610);
    let micro_start = now() - chrono::Duration::seconds(10);
    h.start(&b.id, None);
    let a_now = h.task(&a.id).unwrap();
    assert_eq!(
        (a_now.tracked_secs, a_now.stretches.len(), a_now.duration),
        (3600, 1, 1.0)
    );
    assert_eq!(h.timer().unwrap().elapsed_secs, 3610);
    h.advance(chrono::Duration::seconds(5));
    h.set_elapsed(3615);
    h.stop_day();
    let b_now = h.task(&b.id).unwrap();
    assert_eq!(b_now.tracked_secs, 3615);
    assert_eq!(h.task(&b.id).unwrap().stretch_secs(), 3615);
    // B's hour ended where A's 10 seconds began, so B's new time joins it in one stretch that
    // includes them
    assert_eq!(b_now.stretches.len(), 1);
    assert_eq!(
        at(&b_now.stretches[0].start),
        micro_start - chrono::Duration::hours(1)
    );
    assert!(ends_now(&b_now.stretches[0]));
    assert_disjoint(&h);
}

#[test]
fn a_chain_of_quick_switches_leaves_everything_on_the_last_task() {
    let h = Harness::new();
    h.set_min(60);
    let ids: Vec<String> = (0..5).map(|i| h.add_task(&format!("T{i}"), 0.0).id).collect();
    let started = now();
    for id in &ids {
        h.start(id, None);
        h.advance(chrono::Duration::seconds(5));
        h.set_elapsed(h.timer().unwrap().elapsed_secs + 5);
    }
    // 25 s on the clock, all with the last task (its own 5 s included)
    assert_eq!(h.timer().unwrap().elapsed_secs, 25);
    h.pause();
    for id in &ids[..4] {
        let t = h.task(id).unwrap();
        assert_eq!((t.tracked_secs, t.stretches.len()), (0, 0));
    }
    // the pause variant: the last one is a micro session too, so the break carries all 25 s
    assert_eq!(h.timer().unwrap().elapsed_secs, 25);
    assert_eq!(h.task(&ids[4]).unwrap().tracked_secs, 0);
    h.advance(chrono::Duration::seconds(5));
    h.set_elapsed(30);
    h.start(&ids[4], None);
    let t = h.timer().unwrap();
    assert_eq!(t.elapsed_secs, 30);
    h.advance(chrono::Duration::seconds(40));
    h.set_elapsed(70);
    h.stop_day();
    let last = h.task(&ids[4]).unwrap();
    assert_eq!((last.tracked_secs, last.stretches.len()), (70, 1));
    assert_eq!(at(&last.stretches[0].start), started);
    assert_disjoint(&h);
}

#[test]
fn a_minimum_of_zero_turns_the_rule_off() {
    let h = Harness::new();
    h.set_min(0);
    let a = h.add_task("A", 0.0);
    let b = h.add_task("B", 0.0);
    h.start(&a.id, None);
    h.advance(chrono::Duration::seconds(5));
    h.set_elapsed(5);
    h.start(&b.id, None);
    assert_eq!(h.task(&a.id).unwrap().tracked_secs, 5);
    assert_eq!(h.timer().unwrap().elapsed_secs, 0);
    assert_disjoint(&h);
}

#[test]
fn a_session_exactly_at_the_minimum_is_kept() {
    let h = Harness::new();
    h.set_min(60);
    let a = h.add_task("A", 0.0);
    let b = h.add_task("B", 0.0);
    h.start(&a.id, None);
    h.advance(chrono::Duration::seconds(60));
    h.set_elapsed(60);
    h.start(&b.id, None);
    assert_eq!(h.task(&a.id).unwrap().tracked_secs, 60);
    assert_eq!(h.timer().unwrap().elapsed_secs, 0);
    assert_disjoint(&h);
}

#[test]
fn a_short_session_before_a_pause_goes_to_the_break_and_then_the_next_task() {
    let h = Harness::new();
    h.set_min(60);
    let a = h.add_task("A", 0.0);
    let b = h.add_task("B", 0.0);
    let started = now();
    h.start(&a.id, None);
    h.advance(chrono::Duration::seconds(20));
    h.set_elapsed(20);
    h.pause();
    let brk = h.timer().unwrap();
    assert!(brk.is_break);
    assert_eq!(brk.elapsed_secs, 20);
    assert_eq!(brk.resume_task_id.as_deref(), Some(a.id.as_str()));
    assert_eq!(h.task(&a.id).unwrap().tracked_secs, 0);
    h.advance(chrono::Duration::minutes(2));
    h.set_elapsed(20 + 120);
    h.start(&b.id, None);
    // the short break (with A's 20 s) went to B; no break task is left
    assert!(h.breaks().is_empty());
    assert_eq!(h.timer().unwrap().elapsed_secs, 140);
    h.advance(chrono::Duration::seconds(10));
    h.set_elapsed(150);
    h.stop_day();
    let b_now = h.task(&b.id).unwrap();
    assert_eq!(b_now.tracked_secs, 150);
    assert_eq!(at(&b_now.stretches[0].start), started);
    assert_eq!(h.task(&a.id).unwrap().tracked_secs, 0);
    assert_disjoint(&h);
}

#[test]
fn a_back_dated_start_combines_with_a_short_session_without_counting_twice() {
    let h = Harness::new();
    h.set_min(60);
    let a = h.add_task("A", 0.0);
    let b = h.add_task("B", 0.0);
    let started = now();
    h.start(&a.id, None);
    h.advance(chrono::Duration::seconds(50));
    h.set_elapsed(50);
    // B started 20 s ago: A's own part is 30 s, B has 30 + 20 = 50 s, the wall time
    h.start(&b.id, Some(20));
    assert_eq!(h.timer().unwrap().elapsed_secs, 50);
    assert_eq!(h.task(&a.id).unwrap().tracked_secs, 0);
    h.stop_day();
    let b_now = h.task(&b.id).unwrap();
    assert_eq!(b_now.tracked_secs, 50);
    assert_eq!(at(&b_now.stretches[0].start), started);
    assert_disjoint(&h);
}

#[test]
fn stopping_the_day_keeps_a_short_session_on_its_task() {
    let h = Harness::new();
    h.set_min(60);
    let a = h.add_task("A", 0.0);
    h.start(&a.id, None);
    h.advance(chrono::Duration::seconds(20));
    h.set_elapsed(20);
    h.stop_day();
    let a_now = h.task(&a.id).unwrap();
    assert_eq!((a_now.tracked_secs, a_now.stretches.len()), (20, 1));
    assert_disjoint(&h);
}

#[test]
fn a_changed_minimum_takes_effect_on_the_next_switch() {
    let h = Harness::new();
    h.set_min(60);
    let a = h.add_task("A", 0.0);
    let b = h.add_task("B", 0.0);
    let c = h.add_task("C", 0.0);
    h.start(&a.id, None);
    h.advance(chrono::Duration::seconds(30));
    h.set_elapsed(30);
    h.set_min(10);
    h.start(&b.id, None);
    assert_eq!(h.task(&a.id).unwrap().tracked_secs, 30);
    h.advance(chrono::Duration::seconds(30));
    h.set_elapsed(30);
    h.set_min(600);
    h.start(&c.id, None);
    assert_eq!(h.task(&b.id).unwrap().tracked_secs, 0);
    assert_eq!(h.timer().unwrap().elapsed_secs, 30);
    assert_disjoint(&h);
}

#[test]
fn a_tracked_tasks_duration_is_put_back_when_its_short_session_is_discarded() {
    let h = Harness::new();
    h.set_min(60);
    let a = h.add_task("A", 0.0);
    let b = h.add_task("B", 0.0);
    h.start(&a.id, None);
    h.advance(chrono::Duration::hours(1));
    h.set_elapsed(3600);
    h.start(&b.id, None);
    h.advance(chrono::Duration::seconds(10));
    h.set_elapsed(10);
    h.start(&a.id, None);
    // starting a tracked task plans 15 minutes past its duration (and the 10 s handed over)
    assert!(h.task(&a.id).unwrap().duration > 1.25);
    h.advance(chrono::Duration::seconds(10));
    h.set_elapsed(3610);
    h.start(&b.id, None);
    let a_now = h.task(&a.id).unwrap();
    assert_eq!(
        (a_now.duration, a_now.tracked, a_now.tracked_secs),
        (1.0, true, 3600)
    );
    assert_disjoint(&h);
}

/// Every task's tracked time equals the sum of its stretches. `ctx` is put before the task's title
/// in a failure message (pass "" or a label ending in a space or colon).
fn assert_tracked_is_stretch_sum(h: &Harness, ctx: &str) {
    for t in h.tasks() {
        assert_eq!(t.tracked_secs as i64, t.stretch_secs(), "{ctx}{}", t.title);
    }
}

#[test]
fn tracked_time_equals_the_stretch_sum_after_a_carried_over_session() {
    let h = Harness::new();
    h.set_min(60);
    let a = h.add_task("A", 0.0);
    let b = h.add_task("B", 0.0);
    h.start(&a.id, None);
    h.advance(chrono::Duration::hours(1));
    h.set_elapsed(3600);
    h.start(&b.id, None);
    h.advance(chrono::Duration::hours(1));
    h.set_elapsed(3600);
    h.start(&a.id, None);
    h.advance(chrono::Duration::seconds(10));
    h.set_elapsed(3610);
    h.start(&b.id, None);
    assert_tracked_is_stretch_sum(&h, "");
    h.advance(chrono::Duration::seconds(5));
    h.set_elapsed(3615);
    h.stop_day();
    assert_tracked_is_stretch_sum(&h, "");
    assert_eq!(h.task(&a.id).unwrap().tracked_secs, 3600);
    assert_eq!(h.task(&b.id).unwrap().tracked_secs, 3615);
}

/// Random switches, pauses, resumes and stops with the minimum segment on: after every step each
/// task's tracked time is the sum of its stretches, so a carried-over session is on one task only.
#[test]
fn tracked_time_equals_the_stretch_sum_through_random_switches() {
    for seed in 0..100u64 {
        let h = Harness::new();
        h.set_min(60);
        let ids: Vec<String> = (0..3).map(|i| h.add_task(&format!("T{i}"), 0.0).id).collect();
        let mut x = seed
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        let mut steps = vec![];
        for _ in 0..25 {
            x = x
                .wrapping_mul(6364136223846793005)
                .wrapping_add(1442695040888963407);
            let dt = [0i64, 1, 3, 10, 30, 59, 61, 120, 449, 451, 600, 3600][((x >> 20) % 12) as usize];
            if let Some(t) = h.timer() {
                h.advance(chrono::Duration::seconds(dt));
                h.set_elapsed(t.elapsed_secs + dt as u64);
            }
            match (x >> 33) % 100 {
                0..=59 => {
                    let id = &ids[((x >> 40) % 3) as usize];
                    // a back-date never exceeds the current session
                    let back = h.timer().filter(|t| !t.is_break && (x >> 50) % 3 == 0).map(|t| {
                        let own = t
                            .elapsed_secs
                            .saturating_sub(h.task(&t.task_id).unwrap().tracked_secs);
                        (own / 2).min(dt as u64)
                    });
                    steps.push(format!("start {id} after {dt}s, back-dated {back:?}"));
                    h.start(id, back);
                }
                60..=79 => {
                    steps.push(format!("pause after {dt}s"));
                    h.pause();
                }
                80..=89 => {
                    steps.push(format!("resume after {dt}s"));
                    h.resume();
                }
                _ => {
                    steps.push(format!("stop after {dt}s"));
                    h.stop_day();
                }
            }
            assert_tracked_is_stretch_sum(&h, &format!("seed {seed}: {steps:?}: "));
        }
    }
}

#[test]
fn a_short_session_before_a_long_break_stays_in_the_break_and_the_sums_hold() {
    let h = Harness::new();
    h.set_min(60);
    let a = h.add_task("A", 0.0);
    let b = h.add_task("B", 0.0);
    h.start(&a.id, None);
    h.advance(chrono::Duration::seconds(20));
    h.set_elapsed(20);
    h.pause();
    // a break of ten minutes is not handed on: it keeps A's 20 s, so A has none
    h.advance(chrono::Duration::minutes(10));
    h.set_elapsed(620);
    h.start(&b.id, None);
    let brk = h.breaks();
    assert_eq!((brk.len(), brk[0].tracked_secs), (1, 620));
    assert_eq!(h.task(&a.id).unwrap().tracked_secs, 0);
    assert_tracked_is_stretch_sum(&h, "");
}

#[test]
fn stopping_the_day_credits_a_short_session_to_its_own_task_and_the_sums_hold() {
    let h = Harness::new();
    h.set_min(60);
    let a = h.add_task("A", 0.0);
    h.start(&a.id, None);
    h.advance(chrono::Duration::seconds(20));
    h.set_elapsed(20);
    h.stop_day();
    assert_eq!(h.task(&a.id).unwrap().tracked_secs, 20);
    assert_tracked_is_stretch_sum(&h, "");
}

fn give_stretches(h: &Harness, id: &str, spans: &[(&str, &str)]) {
    let state = h.app.state::<AppState>();
    let mut store = state.store.lock().unwrap();
    let t = store.tasks.iter_mut().find(|t| t.id == id).unwrap();
    t.stretches = spans
        .iter()
        .map(|&(a, b)| crate::store::Stretch::tracked(a.into(), b.into()))
        .collect();
    t.tracked_secs = t.stretch_secs() as u64;
    t.tracked = true;
}

#[test]
fn any_change_joins_touching_stretches_of_a_task_and_announces_it() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    give_stretches(
        &h,
        &a.id,
        &[
            ("2026-10-09T09:00:00+00:00", "2026-10-09T09:30:00+00:00"),
            ("2026-10-09T09:30:00+00:00", "2026-10-09T10:00:00+00:00"),
        ],
    );
    h.take_events();
    apply(h.app.handle(), |_| Ok(())).unwrap();
    let t = h.task(&a.id).unwrap();
    assert_eq!(t.stretches.len(), 1);
    assert_eq!(t.tracked_secs, 3600);
    assert_eq!(count(&h.take_events(), "task-updated"), 1);
    assert_tracked_is_stretch_sum(&h, "");
}

#[test]
fn joining_stretches_of_the_timed_task_moves_its_elapsed_time_with_its_tracked_time() {
    let h = Harness::new();
    let a = h.add_task("A", 1.0);
    h.start(&a.id, None);
    give_stretches(
        &h,
        &a.id,
        &[
            ("2026-10-09T09:00:00+00:00", "2026-10-09T09:30:00+00:00"),
            ("2026-10-09T09:30:01+00:00", "2026-10-09T10:00:00+00:00"),
        ],
    );
    h.set_elapsed(3599 + 120);
    apply(h.app.handle(), |_| Ok(())).unwrap();
    let t = h.task(&a.id).unwrap();
    assert_eq!((t.stretches.len(), t.tracked_secs), (1, 3600));
    // The timer's two minutes since the saved time are still two minutes.
    assert_eq!(h.timer().unwrap().elapsed_secs - t.tracked_secs, 120);
    assert_tracked_is_stretch_sum(&h, "");
}

#[test]
fn roll_over_is_not_recorded_in_the_undo_history() {
    let h = Harness::new();
    h.app.manage(crate::history::HistoryState::default());
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    // 10:07 plus 14 hours is past midnight.
    h.advance(chrono::Duration::hours(14));
    let before = {
        let hs = h.app.state::<crate::history::HistoryState>();
        let g = hs.0.lock().unwrap();
        g.sizes()
    };
    roll_over_if_new_day(h.app.handle()).unwrap();
    assert_ne!(
        h.timer().unwrap().task_id,
        task.id,
        "the roll-over must have happened"
    );
    let hs = h.app.state::<crate::history::HistoryState>();
    let g = hs.0.lock().unwrap();
    assert_eq!(g.sizes(), before);
}

#[test]
fn an_idle_break_ends_the_task_and_starts_the_break_in_the_past() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.advance(secs(40 * 60));
    h.set_elapsed(40 * 60);

    pause_timer_back_with(h.app.handle(), 10 * 60, "idle").unwrap();
    let brk = h.timer().unwrap();
    assert!(brk.is_break);
    assert_eq!(
        (brk.elapsed_secs, brk.resume_task_id.as_deref()),
        (600, Some(task.id.as_str()))
    );
    let t = h.task(&task.id).unwrap();
    assert_eq!(t.tracked_secs, 30 * 60);
    assert_eq!(t.stretches.last().unwrap().secs(), 30 * 60);

    // Back two minutes later: the break holds the 12 minutes since the input stopped.
    h.advance(secs(120));
    h.set_elapsed(720);
    h.resume();
    let b = h.breaks();
    assert_eq!((b.len(), b[0].tracked_secs), (1, 720));
    assert_eq!(h.timer().unwrap().task_id, task.id);
}

#[test]
fn an_idle_break_reaches_back_no_further_than_the_session_and_credits_nothing_then() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.advance(secs(5 * 60));
    h.set_elapsed(5 * 60);

    pause_timer_back_with(h.app.handle(), 10 * 60, "idle").unwrap();
    let brk = h.timer().unwrap();
    assert_eq!(
        (brk.is_break, brk.elapsed_secs, brk.resume_task_id.as_deref()),
        (true, 300, Some(task.id.as_str()))
    );
    assert_eq!(h.task(&task.id).unwrap().tracked_secs, 0);
}

#[test]
fn an_idle_break_leaving_less_than_the_minimum_discards_the_session() {
    let h = Harness::new();
    h.set_min(60);
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.advance(secs(630));
    h.set_elapsed(630);

    pause_timer_back_with(h.app.handle(), 600, "idle").unwrap();
    assert_eq!(h.timer().unwrap().elapsed_secs, 630);
    assert_eq!(h.task(&task.id).unwrap().tracked_secs, 0);
}

#[test]
fn an_idle_break_during_a_break_does_nothing() {
    let h = Harness::new();
    let task = h.add_task("Write", 1.0);
    h.start(&task.id, None);
    h.set_elapsed(20 * 60);
    h.pause();
    let before = h.timer().unwrap();
    pause_timer_back_with(h.app.handle(), 600, "idle").unwrap();
    assert_eq!(h.timer().unwrap().task_id, before.task_id);
    assert_eq!(h.breaks().len(), 1);
}

fn secs(n: i64) -> chrono::Duration {
    chrono::Duration::seconds(n)
}
