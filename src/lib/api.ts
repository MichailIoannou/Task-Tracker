import { invoke } from '@tauri-apps/api/core';
import type {
	DayTracker,
	LogEntry,
	Oops,
	NewTask,
	PopupMonitor,
	Tag,
	Task,
	Timer
} from '$lib/types';

export const getTasks = () => invoke<Task[]>('get_tasks');
export const createTask = (task: NewTask) => invoke<Task>('create_task', { task });
export const updateTask = (task: Task) => invoke<Task>('update_task', { task });
export const moveTask = (id: string, beforeId: string | null) =>
	invoke<void>('move_task', { id, beforeId });
export const deleteTask = (id: string) => invoke<void>('delete_task', { id });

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

/**
 * Moves one edge of a timeline block (named by its task and the start of its stretch); `steal` false
 * stops at the adjacent block instead of taking its time.
 */
export const resizeStretch = (
	taskId: string,
	stretchStart: string,
	edge: 'start' | 'end',
	to: string,
	steal = true
) => invoke<void>('resize_stretch', { taskId, stretchStart, edge, to, steal });
/** Moves a timeline block in time (keeping its length) so that it starts near `toStart`. */
export const moveStretch = (taskId: string, stretchStart: string, toStart: string) =>
	invoke<void>('move_stretch', { taskId, stretchStart, toStart });
/** Switches the places of two timeline blocks. */
export const swapStretches = (
	a: { taskId: string; stretchStart: string },
	b: { taskId: string; stretchStart: string }
) => invoke<void>('swap_stretches', { a, b });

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

export const getPopupMonitors = () => invoke<PopupMonitor[]>('get_popup_monitors');
/** `null` puts the popup on the primary monitor. */
export const setPopupMonitor = (name: string | null) => invoke<void>('set_popup_monitor', { name });

/** Seconds: a stretch shorter than this is given to the task switched to (0: off). Saved per device. */
export const getMinSegmentSecs = () => invoke<number>('get_min_segment_secs');
export const setMinSegmentSecs = (secs: number) => invoke<void>('set_min_segment_secs', { secs });

/** Desktop: the main window's native title bar and borders (default on). Off: the page draws its own bar. Saved per device. */
export const getNativeDecorations = () => invoke<boolean>('get_native_decorations');
export const getWindowDecorated = () => invoke<boolean>('get_window_decorated');
export const setNativeDecorations = (on: boolean) => invoke<void>('set_native_decorations', { on });

export const logMessage = (level: string, source: string, message: string) =>
	invoke<void>('log_message', { level, source, message });
export const getLogs = () => invoke<LogEntry[]>('get_logs');
export const clearLogs = () => invoke<void>('clear_logs');

export const getOops = () => invoke<Oops[]>('get_oops');
export const dismissOops = (kind: Oops['kind']) => invoke<void>('dismiss_oops', { kind });
export const resolveInterruptedTracking = (extend: boolean) =>
	invoke<void>('resolve_interrupted_tracking', { extend });
