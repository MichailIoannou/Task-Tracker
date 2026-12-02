import { isBreakTask } from '$lib/constants';
import { normalizeTitle } from '$lib/taskSuggest';
import type { Tag, Task } from '$lib/types';

/**
 * A cross-day task: every task (one per day) whose title has the same key (`normalizeTitle`; Rust
 * `crossday::title_key`). Breaks never belong to one. See "Project Overview/CROSS-DAY-TASKS.md".
 */
export interface CrossDayTask {
	key: string;
	/** The title of its newest day-task (an undated one first): the name it goes by. */
	title: string;
	/** Its day-tasks, undated first, then the newest day first (the order of Rust `task_days`). */
	days: Task[];
	/** The tracked seconds of all its days. */
	trackedSecs: number;
	/** The earliest and latest dates it has, null when it has only undated tasks. */
	firstDate: string | null;
	lastDate: string | null;
	hidden: boolean;
	/** Tag id -> how many of its day-tasks carry it. */
	tagCounts: Record<string, number>;
}

/** Undated first, then the newest date first; ties keep their order (Rust `members_newest_first`). */
export function newestFirst(days: Task[]): Task[] {
	return [...days].sort((a, b) => {
		if (!a.date || !b.date) return (a.date ? 1 : 0) - (b.date ? 1 : 0);
		return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
	});
}

/** Every cross-day task, the most recently used first (by latest date; undated-only ones last), then by name. */
export function crossDayTasks(
	tasks: Task[],
	tags: Tag[],
	hidden: readonly string[] = []
): CrossDayTask[] {
	const groups = new Map<string, Task[]>();
	for (const t of tasks) {
		const key = normalizeTitle(t.title);
		if (!key || isBreakTask(t, tags)) continue;
		const list = groups.get(key);
		if (list) list.push(t);
		else groups.set(key, [t]);
	}
	const hiddenKeys = new Set(hidden);
	const out: CrossDayTask[] = [];
	for (const [key, members] of groups) {
		const days = newestFirst(members);
		const dates = days.flatMap((d) => (d.date ? [d.date] : []));
		const tagCounts: Record<string, number> = {};
		for (const d of days) for (const id of d.tagIds) tagCounts[id] = (tagCounts[id] ?? 0) + 1;
		out.push({
			key,
			title: days[0].title,
			days,
			trackedSecs: days.reduce((s, d) => s + d.trackedSecs, 0),
			firstDate: dates.length ? dates[dates.length - 1] : null,
			lastDate: dates[0] ?? null,
			hidden: hiddenKeys.has(key),
			tagCounts
		});
	}
	return out.sort((a, b) => {
		if (a.lastDate !== b.lastDate) {
			if (!a.lastDate) return 1;
			if (!b.lastDate) return -1;
			return a.lastDate < b.lastDate ? 1 : -1;
		}
		return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
	});
}

/** The tasks whose name contains `query` (ignoring case and spacing); hidden ones only with `showHidden`. */
export function filterCrossDay(list: CrossDayTask[], query: string, showHidden: boolean) {
	const needle = normalizeTitle(query);
	return list.filter((t) => (showHidden || !t.hidden) && (!needle || t.key.includes(needle)));
}

/** The dates both tasks have: the days a merge of the two would combine into one task. */
export function sharedDates(a: CrossDayTask, b: CrossDayTask): string[] {
	const mine = new Set(a.days.flatMap((d) => (d.date ? [d.date] : [])));
	return [...new Set(b.days.flatMap((d) => (d.date && mine.has(d.date) ? [d.date] : [])))].sort();
}

/**
 * What renaming the task `key` to `newTitle` would do: `target` is the other task already named so
 * (the rename then merges into it), `shared` the dates both have (each ends with one task).
 */
export function renameImpact(
	list: CrossDayTask[],
	key: string,
	newTitle: string
): { target: CrossDayTask | null; shared: string[] } {
	const to = normalizeTitle(newTitle);
	const me = list.find((t) => t.key === key);
	const target = to !== key ? (list.find((t) => t.key === to) ?? null) : null;
	return { target, shared: me && target ? sharedDates(me, target) : [] };
}
