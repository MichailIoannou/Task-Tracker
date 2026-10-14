use super::*;
use std::collections::HashMap;

/// What the stretch merge did to one task: `joined` stretches became one, and the tracked time
/// changed by `d` seconds.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct MergeNote {
    pub(crate) title: String,
    pub(crate) joined: usize,
    pub(crate) d: i64,
}

impl MergeNote {
    /// The log line for a merge made on load.
    pub(crate) fn log_line(&self) -> String {
        if self.joined == 0 {
            return format!(
                "set the tracked time of \"{}\" to its stretch sum on load ({:+} s)",
                self.title, self.d
            );
        }
        let effect = match self.d {
            0 => "tracked time unchanged".to_string(),
            d if d < 0 => format!("tracked time \u{2212}{} s: they overlapped", -d),
            d => format!("tracked time +{d} s: a gap of up to a second closed"),
        };
        format!(
            "joined {} stretches of \"{}\" on load ({effect})",
            self.joined, self.title
        )
    }
}

impl Store {
    /// Joins the touching stretches of every task (`Task::merge_stretches`); the one rule that
    /// keeps a task from showing two back-to-back blocks, run by `changes::normalise` after every
    /// change. A closed gap or a removed overlap changes the stretch sum, and `tracked_secs` with
    /// it (it stays the stretch sum). When the task is the timed one, the timer's elapsed time moves
    /// by the same amount (so its open block stays where it is); any other task gets its duration
    /// re-derived. Returns the tasks that changed and whether the timer moved.
    pub fn merge_adjacent_stretches(&mut self, timer: &mut Option<Timer>) -> (Vec<Task>, bool) {
        let timed = timer.as_mut().map(|r| (r.task_id.as_str(), &mut r.elapsed_secs));
        let MergeReport { changed, moved, .. } = self.merge_stretches_noting(timed);
        (changed, moved)
    }

    /// The other task of the same day that already has `title` (trimmed, ignoring case), which a
    /// task named so would have to be merged with. Undated tasks and breaks have none: a day's
    /// names are unique, but several breaks are normal.
    pub fn find_day_twin(&self, id: &str, title: &str) -> Option<&Task> {
        let me = self.task(id)?;
        let date = me.date.as_ref()?;
        if self.is_break(me) {
            return None;
        }
        let name = title.trim().to_lowercase();
        self.tasks.iter().find(|t| {
            t.id != id
                && t.date.as_ref() == Some(date)
                && t.title.trim().to_lowercase() == name
                && !self.is_break(t)
        })
    }

    /// Merges every pair of day twins left (see `find_day_twin`; the earlier task stays), however
    /// they came about (a move to another day, an import, old data). Returns, per merge, the kept
    /// task and the id of the absorbed one. Run by `changes::normalise`.
    pub fn merge_day_twins(&mut self, timer: &mut Option<Timer>) -> Vec<(Task, String)> {
        // The first task of each (date, name) stays; every later one is absorbed into it, the
        // groups in the order of their first task.
        let mut first: HashMap<(&String, String), usize> = HashMap::new();
        let mut pairs: Vec<(usize, String, String)> = vec![];
        for (i, t) in self.tasks.iter().enumerate() {
            let Some(date) = t.date.as_ref().filter(|_| !self.is_break(t)) else {
                continue;
            };
            let kept = *first.entry((date, t.title.trim().to_lowercase())).or_insert(i);
            if kept != i {
                pairs.push((kept, self.tasks[kept].id.clone(), t.id.clone()));
            }
        }
        pairs.sort_by_key(|p| p.0);
        let mut out = vec![];
        for (_, keep, gone) in pairs {
            match self.merge_tasks(&keep, &gone, timer) {
                Ok(kept) => out.push((kept, gone)),
                Err(_) => break,
            }
        }
        out
    }

    /// Merges task `absorbed` into `keep` (the one that stays, with its id, title, status and date):
    /// stretches are pooled (touching ones are joined afterwards by `merge_adjacent_stretches`, run
    /// by `changes::apply`), tracked time added, descriptions joined by a blank line, tags and
    /// custom properties (by id) unioned. A timer on either task keeps its elapsed time as the sum
    /// and a timer on `absorbed` (or a break resuming it) now points at `keep`. Returns `keep`.
    pub fn merge_tasks(
        &mut self,
        keep_id: &str,
        absorbed_id: &str,
        timer: &mut Option<Timer>,
    ) -> Result<Task, String> {
        if keep_id == absorbed_id {
            return Err("cannot merge a task into itself".into());
        }
        let (ki, ai) = (self.task_pos(keep_id)?, self.task_pos(absorbed_id)?);
        if self.is_break(&self.tasks[ki]) || self.is_break(&self.tasks[ai]) {
            return Err("breaks cannot be merged".into());
        }
        let gone = self.tasks.remove(ai);
        let ki = if ai < ki { ki - 1 } else { ki };
        let keep = &mut self.tasks[ki];
        let kept_secs = keep.tracked_secs;
        keep.stretches.extend(gone.stretches);
        keep.sort_stretches();
        keep.tracked_secs += gone.tracked_secs;
        keep.tracked |= gone.tracked;
        for tag in gone.tag_ids {
            if !keep.tag_ids.contains(&tag) {
                keep.tag_ids.push(tag);
            }
        }
        for prop in gone.custom_properties {
            if !keep.custom_properties.iter().any(|p| p.id == prop.id) {
                keep.custom_properties.push(prop);
            }
        }
        if keep.description.trim().is_empty() {
            keep.description = gone.description;
        } else if !gone.description.trim().is_empty() {
            keep.description = format!("{}\n\n{}", keep.description, gone.description);
        }
        let mut gone_timed = false;
        if let Some(t) = timer.as_mut() {
            if t.task_id == absorbed_id {
                gone_timed = true;
                t.task_id = keep_id.to_string();
                // Its elapsed time already holds the absorbed task's seconds; add the kept ones.
                t.elapsed_secs += kept_secs;
                keep.duration = gone.duration;
            } else if t.task_id == keep_id {
                t.elapsed_secs += gone.tracked_secs;
            }
            if t.resume_task_id.as_deref() == Some(absorbed_id) {
                t.resume_task_id = Some(keep_id.to_string());
            }
        }
        let timed = gone_timed
            || timer
                .as_ref()
                .is_some_and(|t| t.task_id == keep_id && !t.is_break);
        if !timed {
            if keep.tracked {
                keep.rederive_duration();
            } else {
                keep.duration += gone.duration;
            }
        }
        keep.updated_at = now();
        Ok(keep.clone())
    }
}
