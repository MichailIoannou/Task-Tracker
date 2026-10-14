use super::*;

const TAG_COLORS: [&str; 9] = [
    "nord11", "nord13", "nord7", "nord8", "nord9", "nord10", "nord12", "nord14", "nord15",
];

impl Store {
    /// The id of the Break tag, read-only. Every loaded or imported store has it (`migrate`
    /// makes it, and `delete_tag` / `update_tag` keep it), so `None` only happens for a bare
    /// `Store::default()`; callers fall back to `ensure_break_tag` then.
    pub fn break_tag_id(&self) -> Option<String> {
        self.tags
            .iter()
            .find(|t| is_break_name(&t.name))
            .map(|t| t.id.clone())
    }

    /// Whether the task carries the Break tag.
    pub fn is_break(&self, task: &Task) -> bool {
        self.tags
            .iter()
            .any(|g| is_break_name(&g.name) && task.tag_ids.contains(&g.id))
    }

    pub fn create_task(&mut self, new: NewTask) -> Task {
        let now = now();
        let mut date = new.date;
        stamp_date(&mut date, new.status);
        let task = Task {
            id: uuid::Uuid::new_v4().to_string(),
            title: new.title,
            date,
            duration: new.duration,
            status: new.status,
            tag_ids: new.tag_ids,
            description: String::new(),
            custom_properties: vec![],
            completed_at: (new.status == TaskStatus::Done).then(|| now.clone()),
            created_at: now.clone(),
            updated_at: now,
            tracked: false,
            tracked_secs: 0,
            stretches: vec![],
        };
        self.tasks.push(task.clone());
        task
    }

    /// Like `create_task`, but a task named like another task of its day (see `find_day_twin`) is
    /// merged into that one instead (its plan adds nothing); returns the surviving task and the
    /// id of the created task that was absorbed, if any.
    pub fn create_or_merge_task(
        &mut self,
        new: NewTask,
        timer: &mut Option<Timer>,
    ) -> (Task, Option<String>) {
        let created = self.create_task(new);
        let Some(twin) = self
            .find_day_twin(&created.id, &created.title)
            .map(|t| t.id.clone())
        else {
            return (created, None);
        };
        let set_duration = |store: &mut Self, secs: f64| {
            if let Some(t) = store.task_mut(&created.id) {
                t.duration = secs;
            }
        };
        // The new task brings no time of its own to the merge.
        set_duration(self, 0.0);
        match self.merge_tasks(&twin, &created.id, timer) {
            Ok(kept) => (kept, Some(created.id)),
            Err(_) => {
                set_duration(self, created.duration);
                (created, None)
            }
        }
    }

    /// `running`: the task's timer is running, so a changed duration is its plan, not its tracked time.
    pub fn update_task(&mut self, mut task: Task, running: bool) -> Result<Task, String> {
        let i = self.task_pos(&task.id)?;
        let old = &mut self.tasks[i];
        let now = now();
        stamp_date(&mut task.date, task.status);
        task.tracked |= old.tracked;
        // The exact time is only changed by tracking, or by editing the duration of a task at rest
        // down: an edit never adds tracked time, which would have no stretch on the timeline.
        // Stretches belong to the backend (the caller's copy may be stale); an edit that shrinks the
        // exact time shortens them from the end, one that grows it leaves them alone. A task with
        // stretches then has their sum as tracked time: a longer duration is only the plan.
        let edited = old.tracked && !running && round_secs(task.duration) != round_secs(old.duration);
        let secs = if edited {
            round_secs(task.duration).min(old.tracked_secs)
        } else {
            old.tracked_secs
        };
        task.stretches = old.stretches.clone();
        task.trim_stretches(secs);
        task.tracked_secs = if task.stretches.is_empty() {
            secs
        } else {
            task.stretch_secs() as u64
        };
        task.created_at = old.created_at.clone();
        task.updated_at = now.clone();
        task.completed_at = match (task.status, old.status) {
            (TaskStatus::Done, TaskStatus::Done) => old.completed_at.clone().or(Some(now)),
            (TaskStatus::Done, _) => Some(now),
            _ => None,
        };
        *old = task.clone();
        Ok(task)
    }

    pub fn delete_task(&mut self, id: &str) -> Result<(), String> {
        let i = self.task_pos(id)?;
        self.tasks.remove(i);
        Ok(())
    }

    /// Moves a task to just before `before_id`, or to the end when `None`. The stored order is the manual order.
    pub fn move_task(&mut self, id: &str, before_id: Option<&str>) -> Result<(), String> {
        let from = self.task_pos(id)?;
        if let Some(b) = before_id {
            self.task_pos(b)?;
            if b == id {
                return Ok(());
            }
        }
        let task = self.tasks.remove(from);
        let to = match before_id {
            Some(b) => self
                .tasks
                .iter()
                .position(|t| t.id == b)
                .unwrap_or(self.tasks.len()),
            None => self.tasks.len(),
        };
        self.tasks.insert(to, task);
        Ok(())
    }

    pub fn create_tag(&mut self, name: &str) -> Tag {
        let name = name.trim();
        if let Some(existing) = self
            .tags
            .iter()
            .find(|t| t.name.to_lowercase() == name.to_lowercase())
        {
            return existing.clone();
        }
        let tag = Tag {
            id: uuid::Uuid::new_v4().to_string(),
            name: name.to_string(),
            color: TAG_COLORS[self.tags.len() % TAG_COLORS.len()].to_string(),
            track: true,
        };
        self.tags.push(tag.clone());
        tag
    }

    /// The Break tag keeps its name and stays untracked; only its colour changes. No other tag may
    /// take the name.
    pub fn update_tag(&mut self, mut tag: Tag) -> Result<Tag, String> {
        let old = self
            .tags
            .iter_mut()
            .find(|t| t.id == tag.id)
            .ok_or_else(|| format!("tag not found: {}", tag.id))?;
        if is_break_name(&old.name) {
            tag.name = BREAK_NAME.to_string();
            tag.track = false;
        } else if is_break_name(&tag.name) {
            return Err(format!("the name \"{BREAK_NAME}\" is taken by the Break tag"));
        }
        *old = tag.clone();
        Ok(tag)
    }

    pub fn delete_tag(&mut self, id: &str) -> Result<(), String> {
        if self.tags.iter().any(|t| t.id == id && is_break_name(&t.name)) {
            return Err(format!("the {BREAK_NAME} tag cannot be deleted"));
        }
        let before = self.tags.len();
        self.tags.retain(|t| t.id != id);
        if self.tags.len() == before {
            return Err(format!("tag not found: {id}"));
        }
        for task in &mut self.tasks {
            task.tag_ids.retain(|t| t != id);
        }
        Ok(())
    }
}
