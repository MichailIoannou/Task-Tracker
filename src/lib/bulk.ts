// What a multi-select bulk action sends (`applyBatch` steps: one save, one undo step), and the
// combined view of several selected cross-day tasks (the Tasks page with 2+ names selected).
import type { BatchOp } from '$lib/api';
import type { CrossDayTask } from '$lib/crossDay';
import type { Tag, Task, TaskStatus } from '$lib/types';

/** `tasks` with `changes` (plain fields) applied, as update steps; tasks it would not change are left out. */
export function updateOps(tasks: Task[], changes: Partial<Task>): BatchOp[] {
	const keys = Object.keys(changes) as (keyof Task)[];
	return tasks
		.filter((t) => keys.some((k) => t[k] !== changes[k]))
		.map((t) => ({ op: 'update', task: { ...t, ...changes } }));
}

export const statusOps = (tasks: Task[], status: TaskStatus) => updateOps(tasks, { status });

export const deleteOps = (ids: string[]): BatchOp[] => ids.map((id) => ({ op: 'delete', id }));

/** Moves `ids`, in this order, to just before `beforeId` (the end when null). */
export const moveOps = (ids: string[], beforeId: string | null): BatchOp[] =>
	ids.filter((id) => id !== beforeId).map((id) => ({ op: 'move', id, beforeId }));

/** Whether all, some or none of `tasks` carry the tag. */
export function tagState(tasks: Task[], tagId: string): 'all' | 'some' | 'none' {
	const n = tasks.filter((t) => t.tagIds.includes(tagId)).length;
	return n === 0 ? 'none' : n === tasks.length ? 'all' : 'some';
}

/** Puts the tag on every one of `tasks` (`on`) or takes it off them all. */
export const tagOps = (tasks: Task[], tagId: string, on: boolean): BatchOp[] =>
	tasks
		.filter((t) => t.tagIds.includes(tagId) !== on)
		.map((t) => ({
			op: 'update',
			task: { ...t, tagIds: on ? [...t.tagIds, tagId] : t.tagIds.filter((id) => id !== tagId) }
		}));

// --- several cross-day tasks (the Tasks page) ---

/** Hides or shows each of `tasks` that is not so already. */
export const hideOps = (tasks: CrossDayTask[], hidden: boolean): BatchOp[] =>
	tasks.filter((t) => t.hidden !== hidden).map((t) => ({ op: 'hide', title: t.title, hidden }));

/** Puts the tag on every day of each of `tasks` (`on`), or takes it off every day. */
export const crossTagOps = (tasks: CrossDayTask[], tagId: string, on: boolean): BatchOp[] =>
	tasks
		.filter((t) => (on ? (t.tagCounts[tagId] ?? 0) < t.days.length : t.tagCounts[tagId]))
		.map((t) => ({ op: 'tag', title: t.title, tagId, on }));

/** Merges every task of `tasks` but `keep` into `keep`. */
export const mergeOps = (keep: CrossDayTask, tasks: CrossDayTask[]): BatchOp[] =>
	tasks
		.filter((t) => t.key !== keep.key)
		.map((t) => ({ op: 'merge', keepTitle: keep.title, absorbedTitle: t.title }));

/** One day of a selected task, for the combined days table. */
export interface CombinedDay {
	day: Task;
	task: CrossDayTask;
}

/** The numbers, the days and the tags that several selected tasks have together. */
export interface Combined {
	/** Every day of every task: undated first, then the newest date first. */
	days: CombinedDay[];
	/** The distinct dates they were used on, oldest first. */
	dates: string[];
	/** How many of those dates more than one of them was used on. */
	shared: number;
	trackedSecs: number;
}

export function combine(tasks: CrossDayTask[]): Combined {
	const days = tasks
		.flatMap((task) => task.days.map((day) => ({ day, task })))
		.sort((a, b) => (b.day.date ?? '￿').localeCompare(a.day.date ?? '￿'));
	const perDate = new Map<string, number>();
	for (const { day } of days) if (day.date) perDate.set(day.date, (perDate.get(day.date) ?? 0) + 1);
	return {
		days,
		dates: [...perDate.keys()].sort(),
		shared: [...perDate.values()].filter((n) => n > 1).length,
		trackedSecs: tasks.reduce((s, t) => s + t.trackedSecs, 0)
	};
}

/**
 * The tags on any of `tasks`, most widely used first: `full` counts the tasks that have it on every
 * day (it is common when that is all of them), `any` those that have it on some day.
 */
export function commonTags(
	tasks: CrossDayTask[],
	tags: Tag[]
): { tag: Tag; full: number; any: number }[] {
	return tags
		.map((tag) => ({
			tag,
			full: tasks.filter((t) => (t.tagCounts[tag.id] ?? 0) >= t.days.length).length,
			any: tasks.filter((t) => (t.tagCounts[tag.id] ?? 0) > 0).length
		}))
		.filter((r) => r.any > 0)
		.sort((a, b) => b.full - a.full || b.any - a.any);
}

/** The name a merge keeps unless another is picked: the task used on the most days, then the most tracked. */
export const byUse = (tasks: CrossDayTask[]) =>
	[...tasks].sort((a, b) => b.days.length - a.days.length || b.trackedSecs - a.trackedSecs);
export const defaultKeep = (tasks: CrossDayTask[]) => byUse(tasks)[0];
