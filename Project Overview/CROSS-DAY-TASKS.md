# Cross-day tasks — design

What the owner asked for: manage a task across the days it was used — global renames, adding / removing a tag on every day, merging two differently named duplicates, splitting some days off under another name, hiding old tasks from autocomplete, seeing when a task was used, and a description per day.

## 1. Identity: the title is the task

A **day-task** is one `Task` in `data.json` (one `date`, or undated). A **cross-day task** is every day-task whose title has the same **title key**: trimmed, inner whitespace collapsed to one space, lower-cased (`title_key` in `src-tauri/src/crossday.rs`, `normalizeTitle` in `src/lib/taskSuggest.ts`, which already defined "the same name" for suggestions). Breaks (tasks carrying the Break tag) never belong to a cross-day task.

Why not an explicit series id on each day-task:

- The app already treats tasks of different days as related only by their title (suggestions, the exact-name tag copy) and makes a day's names unique (`merge_day_twins`). A series id would be a second identity that can disagree with the title (two days with the same title and different ids, or one id with different titles), and every place that creates a task would need to choose an id.
- Every requested operation is expressible as retitling: a global rename retitles every member; a merge retitles the absorbed task's members to the kept task's title, and the existing day-twin merge joins the days that now have two tasks of one name; a split retitles the chosen days to a new name ("not the same task" = "not the same name").
- No migration of tasks, and old files load unchanged.

Consequence: two tasks are the same cross-day task exactly when they have the same name, so "split" always needs a new name, and naming a new task like an old one joins it to the old one (as today).

## 2. Saved-format change (the only one)

One optional top-level field in `data.json`:

```json
"hiddenTitles": ["old project x", "standup"]
```

The title keys hidden from autocomplete (`Store.hidden_titles`, `#[serde(default, rename = "hiddenTitles", skip_serializing_if = "Vec::is_empty")]`). Old files load with none; a file with none hidden is written exactly as before. `Store::migrate` normalises the keys and drops duplicates on every load and import. Import replaces it with the imported file's list (it is part of the data, like tags); export writes it. A key whose tasks were all deleted stays hidden (a new task of that name is still kept out of suggestions until unhidden).

Descriptions per day need no change: every day-task already has its own `description`.

## 3. Backend operations (`src-tauri/src/crossday.rs`)

All go through `changes::apply`: one save, one undo step (`history.rs` snapshots the whole `Store`, `hidden_titles` included), events for every task changed. The day-twin merges a rename causes happen in `changes::normalise` (`merge_day_twins`), inside the same `apply`, so they are part of the same undo step and are announced as `task-deleted` + `task-updated`.

| Command | Does |
| --- | --- |
| `get_hidden_titles() -> string[]` | The hidden keys. |
| `get_task_days(title) -> TaskDay[]` | Every day-task of the cross-day task named `title`: `{ id, date, status, trackedSecs, duration, description, tagIds }`, undated first, then newest day first. |
| `rename_task_everywhere(title, newTitle) -> number` | Every member gets `newTitle` (trimmed, not empty). If `newTitle` names another cross-day task, that task's members get `newTitle` too (one spelling), and days that now hold both are merged (day twins). Hidden: when the old name was hidden and the new name was not an existing task, the new key is hidden instead; the old key is removed. Returns the number of day-tasks renamed. |
| `merge_tasks_everywhere(keepTitle, absorbedTitle) -> number` | `rename_task_everywhere(absorbedTitle, <the kept task's current title>)`; the kept task's hidden state stays, the absorbed key is unhidden. Error when both are the same task or either has no day-tasks. |
| `split_task_days(ids, newTitle) -> number` | The day-tasks `ids` get `newTitle`; error when `newTitle` has the same key as one of them (that would split nothing) or an id is a break / unknown. A `newTitle` that names an existing task moves those days into it (day twins merge). |
| `set_tag_everywhere(title, tagId, on)` | Adds (`on`) or removes the tag on every member; the Break tag is refused (it would turn tasks into breaks); members already in the asked state are left alone (no change, no undo step when none changes). |
| `set_task_hidden(title, hidden)` | Adds / removes the key in `hiddenTitles`. |

Per-day descriptions are edited with the existing `update_task` (through `saveDescription`), one day-task at a time.

Event: `hidden-titles-changed` (payload: the keys) when `hiddenTitles` changed; `Changes.hidden` records it. Undo / redo / import already send `tags-changed`, on which the frontend reloads tasks, tags and the hidden list.

Logs: `renamed "A" to "B" on 5 days`, `merged "A" into "B" (3 days)`, `split 2 days of "A" off as "C"`, `tag "X" added to "A" on 4 days`, `"A" hidden from suggestions`.

### Edge cases

- **Rename into a name a day already has.** The renamed task and the existing one on that day become day twins and `normalise` merges them (`merge_tasks`: stretches pooled, tracked time added, descriptions joined by a blank line, tags unioned; the earlier task in the list stays). The UI says beforehand which days will be combined (`renameImpact` in `src/lib/crossDay.ts`), and Undo takes it all back in one step.
- **Case-only rename** (`foo` → `Foo`): same key, every member is retitled, hidden state unchanged, no merge.
- **Breaks** are never members, cannot be renamed, split or tagged here; `title_key("Break")` of a non-break task is an ordinary task.
- **The running timer** points at a task id, which a rename keeps; when its task is absorbed by a day-twin merge, `merge_tasks` moves the timer (and a break's resume task) to the kept task, as for any merge. When the timed task is renamed, `changes.timer` is set so the popup and the Android notification get the new title.
- **Undated tasks** are members (listed as "No date"); they are never day twins of each other, so two undated tasks of one name stay two.
- **Empty or whitespace title**: refused.
- **Nothing to do** (renaming to the same text, a tag already everywhere): no change, nothing saved, no undo step.

## 4. Frontend

- `src/lib/crossDay.ts` (pure, tested): `crossDayTasks(tasks, tags, hidden)` groups the non-break tasks by key into `{ key, title, days (Task[], newest first), trackedSecs, lastDate, firstDate, hidden, tagCounts }` sorted by last use; `renameImpact(list, key, newTitle)` gives the existing task the new name would merge with and the dates both have; each group's `days` are in the order of `get_task_days`, so the view updates from the task events instead of calling it.
- `hiddenTitles` store in `src/lib/stores/tasks.ts`, loaded with tasks and tags, updated by `hidden-titles-changed`.
- Autocomplete: `createTaskSuggest` takes `hiddenTitles`; `pastTasks(..., hidden)` leaves hidden names out of the suggestions (TaskQuickAdd, the popup's Start new task). Typing a hidden name in full still copies that task's tags (`exact` is not a suggestion).
- **Tasks view** (`/tasks`, desktop; a "Manage tasks" button in the header next to Settings, and a "Used on N days · manage across days" link on the task page), as designed in the figcraft page "Tasks · Redesign" (`Project Overview/task-tracker-ui.figcraft`, 2026-12-02):
  - **List** (left): search, a "Show hidden" switch and a sort button cycling Last used / Name / Most tracked (`sortCrossDay`). In Last used order the list is grouped This week / This month / Older / No date (`recencyGroups`, relative to the `today` store); the other orders are one flat list. Each row: name, "N days · tracked · last date", tag colour dots; a hidden name is greyed with an eye-off icon; ⚠ marks a likely typo duplicate (`similarTasks`: one edit or one swap apart, names over 3 characters).
  - **Overview** when no task is picked (`TasksOverview.svelte`): four totals (task names, used on more than one day, tracked in all, hidden), "Possible duplicates to review" (`duplicatePairs`, each pair once, smaller into bigger) with **Merge into “X”** (merges at once; Undo takes it back) and **Not the same** (the same dismissal as the banner), "Used most often" (`mostUsed`, top 4 by days then time, click to open) and "What you can do here".
  - **Header** of the selected task: the name is the heading, editable in place; **Rename everywhere** appears once it differs (asks before merging into an existing name). **Hide from suggestions** (pressed state when hidden) and **Merge into…** sit beside it.
  - **Duplicate banner** when `similarTasks` finds one: the smaller task (fewer days) is offered "Merge into “X”", the bigger one "Merge it here"; × marks the pair "not a duplicate" (`notDuplicates` store, the window's localStorage, a view preference, not part of the data file).
  - **Usage**: four tiles (Days used, Tracked, First used, Last used) and "When it was used", a year of days in Monday-first week columns shaded by tracked time (`usageWeeks`; hover shows the day and its time).
  - **Tags** inline, each with "all days" or "N of M" and × to remove from every day; a partial tag has "add to all"; "Tag every day" adds one.
  - **Days** table: check box, day (with "as “standup”" for another spelling), status, tracked, the first line of its note (click opens the day's own `BlockEditor` inline), tag dots, open link. Ticking days brings up a floating bar: **Split off as a new task…** (new name; an existing name moves them there), **Move to another task…** (pick an existing task; says which days will be combined) and Clear. When every day is split off or moved, the view follows them to their new task.
  - **Dialogs**: rename-merge and merge show a before → after preview (days counted) and the days that will be combined; split lists the chosen days and how many the task keeps.
- **Task popup** (`TaskView.svelte`, desktop; figcraft page "Task redesign", approved 2026-12-02): 80% of the window (`TaskPanel`, at most 72rem). It opens on the day it was opened from. Under the name, one line with the Tasks page's numbers: "Used on N days · total in all · since <first day> · Manage across days →" ("Only used on this day so far" for one day). **When it was used**: the Tasks page's year calendar (`usageWeeks`, `usageLevel`) filling the width; used days are buttons that show that day, the day shown has an accent outline, and ‹ › step to the earlier / later day ("day 2 of 3"). Below, two even columns: **This day** (the usual fields, tracked times and notes) and **All days** (the Tasks page's days table narrowed: day, status, tracked, then "as “other spelling”" and the note's first line; click shows that day). Showing another day replaces the open task without a history entry (`switchTask`: the panel's shallow state, or the `/task/<id>` page). When the popup is narrower than 48rem (container query), the columns become **This day / All days** tabs, the calendar shows its last half year, and picking a day goes back to This day.
- Phone: not built (the view is desktop-only; the phone keeps the task page).
- The e2e fake backend implements the new commands (`e2e/fake-backend.ts`), including the day-twin merge a rename causes.
