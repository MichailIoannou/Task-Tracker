import { isBreakTask } from '$lib/constants';
import { addDays, startOfWeek } from '$lib/dates';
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

/** How the Tasks list is ordered. */
export type CrossDaySort = 'last-used' | 'name' | 'tracked';

/** `list` in the `sort` order; `crossDayTasks` already gives the last-used order. */
export function sortCrossDay(list: CrossDayTask[], sort: CrossDaySort): CrossDayTask[] {
	if (sort === 'last-used') return list;
	const byName = (a: CrossDayTask, b: CrossDayTask) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
	return [...list].sort(
		sort === 'name' ? byName : (a, b) => b.trackedSecs - a.trackedSecs || byName(a, b)
	);
}

/** The list (in last-used order) in groups by when last used, relative to `today`; empty groups left out. */
export function recencyGroups(
	list: CrossDayTask[],
	today: string
): { label: string; items: CrossDayTask[] }[] {
	const weekAgo = addDays(today, -7);
	const monthAgo = addDays(today, -30);
	const out = ['This week', 'This month', 'Older', 'No date'].map((label) => ({
		label,
		items: [] as CrossDayTask[]
	}));
	for (const t of list) {
		const g = !t.lastDate ? 3 : t.lastDate > weekAgo ? 0 : t.lastDate > monthAgo ? 1 : 2;
		out[g].items.push(t);
	}
	return out.filter((g) => g.items.length);
}

/** Edit distance with adjacent swaps counted as one edit ("stadnup" is one from "standup"). */
function editDistance(a: string, b: string): number {
	const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
	for (let j = 1; j <= b.length; j++) d[0][j] = j;
	for (let i = 1; i <= a.length; i++)
		for (let j = 1; j <= b.length; j++) {
			d[i][j] = Math.min(
				d[i - 1][j] + 1,
				d[i][j - 1] + 1,
				d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
			);
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
				d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
		}
	return d[a.length][b.length];
}

/** The key of a pair of tasks, the same in both orders (for "not a duplicate" dismissals). */
export const pairKey = (a: string, b: string) => (a < b ? `${a}\n${b}` : `${b}\n${a}`);

/**
 * The other tasks whose names look like a typo of `t`'s (one edit apart, names over 3 characters),
 * most days first, leaving out pairs in `dismissed` (`pairKey`s).
 */
export function similarTasks(
	t: CrossDayTask,
	all: CrossDayTask[],
	dismissed: ReadonlySet<string> = new Set()
): CrossDayTask[] {
	if (t.key.length <= 3) return [];
	return all
		.filter(
			(o) =>
				o.key !== t.key &&
				o.key.length > 3 &&
				Math.abs(o.key.length - t.key.length) <= 1 &&
				!dismissed.has(pairKey(t.key, o.key)) &&
				editDistance(t.key, o.key) <= 1
		)
		.sort((a, b) => b.days.length - a.days.length);
}

/** One day of the usage calendar: its tracked seconds, null when the task was not used that day. */
export interface UsageCell {
	date: string;
	secs: number | null;
	future: boolean;
}

/** The last `weeks` weeks up to `today`, one Monday-first column of 7 cells per week, oldest first. */
export function usageWeeks(days: Task[], today: string, weeks = 52): UsageCell[][] {
	const byDate = new Map<string, number>();
	for (const d of days) if (d.date) byDate.set(d.date, (byDate.get(d.date) ?? 0) + d.trackedSecs);
	const start = addDays(startOfWeek(today), -(weeks - 1) * 7);
	return Array.from({ length: weeks }, (_, w) =>
		Array.from({ length: 7 }, (_, i) => {
			const date = addDays(start, w * 7 + i);
			return { date, secs: byDate.get(date) ?? null, future: date > today };
		})
	);
}

/**
 * Every likely-duplicate pair once (see `similarTasks`), as the smaller task (fewer days; on a tie the
 * later in `all`) and the bigger one it would merge into, in the order of `all`.
 */
export function duplicatePairs(
	all: CrossDayTask[],
	dismissed: ReadonlySet<string> = new Set()
): { small: CrossDayTask; big: CrossDayTask }[] {
	const seen = new Set<string>();
	const out: { small: CrossDayTask; big: CrossDayTask }[] = [];
	for (const t of all)
		for (const o of similarTasks(t, all, dismissed)) {
			const pair = pairKey(t.key, o.key);
			if (seen.has(pair)) continue;
			seen.add(pair);
			out.push(t.days.length < o.days.length ? { small: t, big: o } : { small: o, big: t });
		}
	return out;
}

/** The `n` tasks used on the most days, then the most tracked. */
export function mostUsed(all: CrossDayTask[], n = 4): CrossDayTask[] {
	return [...all]
		.sort((a, b) => b.days.length - a.days.length || b.trackedSecs - a.trackedSecs)
		.slice(0, n);
}

/** The shade of a used day in the usage calendars (Tasks page and task popup), by its tracked time. */
export const usageLevel = (secs: number | null) =>
	secs === null
		? 'bg-foreground/8'
		: secs >= 1800
			? 'bg-primary'
			: secs >= 900
				? 'bg-primary/70'
				: 'bg-primary/40';
