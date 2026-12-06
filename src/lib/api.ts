import { invoke } from '@tauri-apps/api/core';
import type { BlockRef, Edge } from '$lib/timelineRules';
import type { HintsState } from '$lib/hints/state';
import type {
	DayTracker,
	LogEntry,
	Oops,
	NewTask,
	PopupMonitor,
	Tag,
	Task,
	TaskDay,
	Timer
} from '$lib/types';

export const getTasks = () => invoke<Task[]>('get_tasks');
export const createTask = (task: NewTask) => invoke<Task>('create_task', { task });
export const updateTask = (task: Task) => invoke<Task>('update_task', { task });
export const findDayTwin = (id: string, title: string) =>
	invoke<Task | null>('find_day_twin', { id, title });
export const mergeTasks = (keepId: string, absorbedId: string) =>
	invoke<Task>('merge_tasks', { keepId, absorbedId });
export const moveTask = (id: string, beforeId: string | null) =>
	invoke<void>('move_task', { id, beforeId });
export const deleteTask = (id: string) => invoke<void>('delete_task', { id });

/** One step of `applyBatch` (batch.rs `BatchOp`): the same rules as the command it names. */
export type BatchOp =
	| { op: 'update'; task: Task }
	| { op: 'delete'; id: string }
	| { op: 'move'; id: string; beforeId: string | null }
	| { op: 'hide'; title: string; hidden: boolean }
	| { op: 'tag'; title: string; tagId: string; on: boolean }
	| { op: 'merge'; keepTitle: string; absorbedTitle: string };
/** Runs `ops` in order as one operation (one save, one undo step), all or nothing: a failing step
 * leaves everything as it was. Resolves to the number of steps run; an empty batch is not sent. */
export const applyBatch = (ops: BatchOp[]) =>
	ops.length ? invoke<number>('apply_batch', { ops }) : Promise.resolve(0);

// Cross-day tasks: every task with the same title key (`normalizeTitle`) is one task across days.
/** The title keys hidden from autocomplete. */
export const getHiddenTitles = () => invoke<string[]>('get_hidden_titles');
/** Every day-task of the task named `title`: undated first, then newest day first. */
export const getTaskDays = (title: string) => invoke<TaskDay[]>('get_task_days', { title });
/** Renames the task on every day; a name another task has merges the days that have both. Resolves to the number of day-tasks renamed. */
export const renameTaskEverywhere = (title: string, newTitle: string) =>
	invoke<number>('rename_task_everywhere', { title, newTitle });
/** Every day of `absorbedTitle` takes `keepTitle`'s name; a day that had both ends with one task. */
export const mergeTasksEverywhere = (keepTitle: string, absorbedTitle: string) =>
	invoke<number>('merge_tasks_everywhere', { keepTitle, absorbedTitle });
/** Gives the day-tasks `ids` the name `newTitle`, so they are no longer the task they were. */
export const splitTaskDays = (ids: string[], newTitle: string) =>
	invoke<number>('split_task_days', { ids, newTitle });
/** Adds (`on`) or removes a tag on every day of the task; resolves to the number of day-tasks changed. */
export const setTagEverywhere = (title: string, tagId: string, on: boolean) =>
	invoke<number>('set_tag_everywhere', { title, tagId, on });
export const setTaskHidden = (title: string, hidden: boolean) =>
	invoke<void>('set_task_hidden', { title, hidden });

export type PeriodKind = 'week' | 'month';
export interface Stats {
	start: string;
	end: string;
	trackedSecs: number;
	plannedSecs: number;
	completed: number;
	byTag: { tagId: string | null; trackedSecs: number }[];
	byDay: { date: string; trackedSecs: number; completed: number }[];
}
export const getStats = (start: string, kind: PeriodKind) =>
	invoke<Stats>('get_stats', { start, kind });

export const getTags = () => invoke<Tag[]>('get_tags');
export const createTag = (name: string) => invoke<Tag>('create_tag', { name });
export const updateTag = (tag: Tag) => invoke<Tag>('update_tag', { tag });
export const deleteTag = (id: string) => invoke<void>('delete_tag', { id });

export const getTimer = () => invoke<Timer | null>('get_timer');
/** Starts a timer for the task (dating it today if undated): a tracked task continues from its duration,
 * any other starts at its planned duration (25 minutes if it has none) with `elapsedSecs` already
 * counted (a back-dated start). */
export const startTimer = (task: Pick<Task, 'id'>, elapsedSecs = 0) =>
	invoke<void>('start_timer', { taskId: task.id, elapsedSecs });
export const pauseTimer = () => invoke<void>('pause_timer');
export const resumeTimer = () => invoke<void>('resume_timer');

const iso = (ms: number) => new Date(ms).toISOString();
const named = (r: BlockRef) => ({ taskId: r.taskId, stretchStart: iso(r.start) });
const block = (r: BlockRef) => ({ block: named(r) });

/**
 * Moves one edge of a timeline block to `to` (epoch ms); `steal` false stops at the adjacent block
 * instead of taking its time.
 */
export const resizeStretch = (r: BlockRef, edge: Edge, to: number, steal = true) =>
	invoke<void>('resize_stretch', { ...block(r), edge, to: iso(to), steal });
/** Moves a timeline block in time (keeping its length) so that it starts near `toStart`; with `steal` over other blocks, taking their time. */
export const moveStretch = (r: BlockRef, toStart: number, steal = true) =>
	invoke<void>('move_stretch', { ...block(r), toStart: iso(toStart), steal });
/** Deletes one timeline block (its stretch); the task stays with its other stretches. */
export const deleteStretch = (r: BlockRef) => invoke<void>('delete_stretch', block(r));
/** Moves only the planned end of a timeline block (its right edge); tracked time never changes, and the end may lie in the future. */
export const resizePlannedEnd = (r: BlockRef, to: number) =>
	invoke<void>('resize_planned_end', { ...block(r), to: iso(to) });
/** Sets the tracked range of a timeline block (the tracked end of a fully planned one); the planned end stays. */
export const setStretchRange = (r: BlockRef, start: number, end: number) =>
	invoke<void>('set_stretch_range', { ...block(r), start: iso(start), end: iso(end) });

/**
 * Places a task on the timeline from `at` (epoch ms): tracked time after the fact when `at` is in the
 * past, one fully planned segment when it is now or later (the backend's `place_task` rule).
 */
export const placeTaskAt = (taskId: string, at: number) =>
	invoke<void>('place_task_at', { taskId, at: iso(at) });
/** Adds a break (a new Break task) of up to 15 minutes at `at` (epoch ms), cut short by the next block, now and the day's end (the backend's `add_break` rule). */
export const addBreakAt = (at: number) => invoke<void>('add_break_at', { at: iso(at) });

export const getDay = () => invoke<DayTracker | null>('get_day');
export const startDay = () => invoke<void>('start_day');
/** The day button's Stop: ends whatever is timed, with no break, and stops the day clock. */
export const stopDay = () => invoke<void>('stop_day');

export const exportData = (path: string) => invoke<void>('export_data', { path });
export const importData = (path: string) => invoke<void>('import_data', { path });
/** Phone only: the same through a `content://` address from the system file picker. */
export const exportToUri = (uri: string) => invoke<void>('export_to_uri', { uri });
export const importFromUri = (uri: string) => invoke<void>('import_from_uri', { uri });

/** Shows the popup at the bottom right, drawn over other windows. */
export const showPopup = () => invoke<void>('show_popup');
/** The popup's own re-show; ignored after the user closed it by hand. */
export const autoShowPopup = () => invoke<void>('auto_show_popup');
/** Closes the popup by hand: nothing re-shows it until a manual open, a new break or a time-up. */
export const dismissPopup = () => invoke<void>('dismiss_popup');
/** Grows the popup upwards (keeping its bottom edge) while its hints show, and back. */
export const setPopupExpanded = (expanded: boolean) =>
	invoke<void>('set_popup_expanded', { expanded });

/** The global key the app itself registers for the popup (Windows), or `null` where a command is bound in the desktop's settings instead (Linux). */
export const getPopupShortcut = () => invoke<string | null>('get_popup_shortcut');

export const getPopupMonitors = () => invoke<PopupMonitor[]>('get_popup_monitors');
/** `null` puts the popup on the primary monitor. */
export const setPopupMonitor = (name: string | null) => invoke<void>('set_popup_monitor', { name });

/** Automatic breaks (desktop): on screen lock (the task continues on unlock) and after `idleMins` without input. */
export type AutoBreak = { onLock: boolean; onIdle: boolean; idleMins: number };
/** The settings saved per device in `settings.json` (settings.rs `Settings`). */
export interface Settings {
	/** `null` puts the popup on the primary monitor; changed with `setPopupMonitor`. */
	popupMonitor: string | null;
	/** Seconds: a stretch shorter than this is given to the task switched to (0: off; 0..=3600). */
	minSegmentSecs: number;
	/** Desktop: the main window's native title bar and borders (default on). Off: the page draws its own bar. */
	nativeDecorations: boolean;
	/** Skip a tab's opening animation if it ran in the last 30 minutes (default on). */
	skipRecentAnimations: boolean;
	/** Long status lists scale and fade toward their edges (default on). */
	wheelEffect: boolean;
	/** A dragged task card also carries its text line for other programs (default off). */
	dragAsText: boolean;
	/** `idleMins` is 1..=240. */
	autoBreak: AutoBreak;
	/** Look for a new version at start and every few hours (default on). */
	autoCheckUpdates: boolean;
	/** Open What's new once on the first start of a new version (default on). */
	whatsNewAfterUpdate: boolean;
	/** The app version that last started on this device; null on a fresh install. */
	lastSeenVersion: string | null;
	/** The version the last update came from. */
	updatedFrom: string | null;
	/** A version the user chose to skip. */
	skippedVersion: string | null;
	/** Onboarding hints: on / off and the sequences seen; `null` until the first start decides (see `firstLaunch` in hints/state.ts). */
	hints: HintsState | null;
}
type VersionKey = 'lastSeenVersion' | 'updatedFrom' | 'skippedVersion';
/** The settings to change; the rest stay as they are. The version strings can be set, not cleared. */
export type SettingsPatch = Partial<
	Omit<Settings, 'popupMonitor' | VersionKey> & Record<VersionKey, string>
>;
export const getSettings = () => invoke<Settings>('get_settings');
/** Changes the settings in `patch` (the backend clamps the numbers; a new `nativeDecorations` applies to the
 * window at once where the platform allows) and returns all the settings as they now are. */
export const updateSettings = (patch: SettingsPatch) =>
	invoke<Settings>('update_settings', { patch });
/** Whether the main window really has its native frame now (it can differ from the setting until a restart). */
export const getWindowDecorated = () => invoke<boolean>('get_window_decorated');

export const logMessage = (level: string, source: string, message: string) =>
	invoke<void>('log_message', { level, source, message });
export const getLogs = () => invoke<LogEntry[]>('get_logs');
export const clearLogs = () => invoke<void>('clear_logs');

export const getOops = () => invoke<Oops[]>('get_oops');
export const dismissOops = (kind: Oops['kind']) => invoke<void>('dismiss_oops', { kind });
export const resolveInterruptedTracking = (extend: boolean) =>
	invoke<void>('resolve_interrupted_tracking', { extend });
/** false when nothing to undo */
export const undo = () => invoke<boolean>('undo');
/** false when nothing to redo */
export const redo = () => invoke<boolean>('redo');
