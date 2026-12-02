use super::*;

/// Reads the tasks of a file written before `tracked_secs` existed: a tracked task's exact time is
/// taken from its duration. A task saved with the field keeps it, 0 included (a tracked task whose
/// stretches were all removed must not get its time back without a stretch).
pub(super) fn migrated_tasks<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Vec<Task>, D::Error> {
    let values = Vec::<serde_json::Value>::deserialize(d)?;
    values
        .into_iter()
        .map(|v| {
            let older = v.get("trackedSecs").is_none();
            let mut t = Task::deserialize(v).map_err(serde::de::Error::custom)?;
            if older && t.tracked {
                t.tracked_secs = round_secs(t.duration);
            }
            Ok(t)
        })
        .collect()
}

/// Reads an optional section that may be damaged: one that cannot be read is dropped (and logged
/// to stderr, which the app records) so the tasks and tags beside it still load.
pub(super) fn lenient<'de, D, T>(d: D) -> Result<Option<T>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: serde::de::DeserializeOwned,
{
    let value = Option::<serde_json::Value>::deserialize(d)?;
    Ok(value.and_then(|v| match serde_json::from_value::<T>(v) {
        Ok(t) => Some(t),
        Err(e) => {
            eprintln!("warning: dropped an unreadable section of data.json: {e}");
            None
        }
    }))
}

impl Store {
    pub fn migrated(self) -> Store {
        self.migrated_noting().0
    }

    /// `migrated`, plus what the load-time stretch merge joined (empty for a clean file).
    pub(crate) fn migrated_noting(mut self) -> (Store, Vec<MergeNote>) {
        let notes = self.migrate();
        (self, notes)
    }

    /// The one place old data is brought forward, run on every load and import: the Break tag
    /// exists (`ensure_break_tag`), and a task the old code made for untracked time (titled
    /// "Untracked", tagged Other) becomes a break (titled "Break", tagged Break instead of Other).
    /// The Other tag itself stays, now an ordinary tag.
    pub(super) fn migrate(&mut self) -> Vec<MergeNote> {
        // Touching stretches of one task become one (see `merge_adjacent_stretches`); the saved
        // timer's task moves its elapsed time with its tracked time.
        let mut saved = self.timer.take();
        let timed = saved.as_mut().map(|r| (r.task_id.as_str(), &mut r.elapsed_secs));
        let mut notes = self.merge_stretches_noting(timed).notes;
        // `tracked_secs` is the stretch sum of a task that has stretches: a file where it is not
        // (an edit that grew it) is repaired, the timer's elapsed time moving with it.
        for t in self.tasks.iter_mut().filter(|t| !t.stretches.is_empty()) {
            let sum = t.stretch_secs();
            let d = sum - t.tracked_secs as i64;
            if d == 0 {
                continue;
            }
            shift_secs(&mut t.tracked_secs, d);
            t.tracked |= sum > 0;
            if let Some(r) = saved.as_mut().filter(|r| r.task_id == t.id) {
                shift_secs(&mut r.elapsed_secs, d);
            }
            notes.push(MergeNote {
                title: t.title.clone(),
                joined: 0,
                d,
            });
        }
        self.timer = saved;
        self.normalise_hidden_titles();
        let brk = self.ensure_break_tag();
        let other = self
            .tags
            .iter()
            .find(|t| t.name.eq_ignore_ascii_case("Other"))
            .map(|t| t.id.clone());
        let Some(other) = other else { return notes };
        for t in self
            .tasks
            .iter_mut()
            .filter(|t| t.title == "Untracked" && t.tag_ids.contains(&other))
        {
            t.title = BREAK_NAME.to_string();
            t.tag_ids.retain(|id| *id != other);
            if !t.tag_ids.contains(&brk) {
                t.tag_ids.push(brk.clone());
            }
        }
        notes
    }

    /// The merge behind `merge_adjacent_stretches`, over the timed task's id and elapsed time (a
    /// `Timer` or a `SavedTimer`, so load can use it too); also says, per changed task, what it
    /// joined, and whether the elapsed time moved.
    pub(crate) fn merge_stretches_noting(&mut self, mut timed: Option<(&str, &mut u64)>) -> MergeReport {
        let mut changed = vec![];
        let mut notes = vec![];
        let mut moved = false;
        for t in self.tasks.iter_mut() {
            let count = t.stretches.len();
            let Some(d) = t.merge_stretches() else { continue };
            notes.push(MergeNote {
                title: t.title.clone(),
                joined: count - t.stretches.len() + 1,
                d,
            });
            if d != 0 {
                let elapsed = timed
                    .as_mut()
                    .filter(|(id, _)| *id == t.id)
                    .map(|(_, e)| &mut **e);
                moved |= t.retime(d, elapsed);
            }
            t.updated_at = now();
            changed.push(t.clone());
        }
        MergeReport {
            changed,
            notes,
            moved,
        }
    }

    /// Makes the Break tag if missing and fixes it (named "Break", not tracked); returns its id.
    /// Run by `migrate` on every load and import. A tag made here is not announced: it is only
    /// made where the list has none, which a loaded store never is.
    pub(crate) fn ensure_break_tag(&mut self) -> String {
        if let Some(t) = self.tags.iter_mut().find(|t| is_break_name(&t.name)) {
            t.name = BREAK_NAME.to_string();
            t.track = false;
            return t.id.clone();
        }
        let tag = self.create_tag(BREAK_NAME);
        self.update_tag(Tag { track: false, ..tag })
            .expect("just created")
            .id
    }
}
