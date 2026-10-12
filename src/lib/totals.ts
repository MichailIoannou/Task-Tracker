import type { Tag, Task, Timer } from '$lib/types';
import { QUARTER_SECS } from '$lib/utils';

/** Seconds a task counts for: its tracked time, the timer's live count while it is being timed (see
 * `spentSecs`). The plan (duration) is never counted: a task never tracked counts 0. */
export function taskSecs(task: Task, timer: Timer | null = null): number {
	return spentSecs(task, timer);
}

/** Seconds tracked on a task: the timer's live count while it is being timed, else the stored time. */
export function spentSecs(task: Task, timer: Timer | null): number {
	return timer && !timer.isBreak && timer.taskId === task.id ? timer.elapsedSecs : task.trackedSecs;
}

/** Hours rounded to the nearest 15 minutes. */
export function roundQuarterHours(secs: number): number {
	return Math.round(secs / QUARTER_SECS) / 4;
}

/** The tasks that count: those without a tag whose Track is off (like Break). */
export function countedTasks(tasks: Task[], tags: Tag[]): Task[] {
	const untracked = new Set(tags.filter((t) => !t.track).map((t) => t.id));
	return tasks.filter((t) => !t.tagIds.some((id) => untracked.has(id)));
}

/** Total seconds, exact; tasks carrying a tag whose Track is off (like Break) are left out. */
export function sumSecs(tasks: Task[], tags: Tag[], timer: Timer | null = null): number {
	return countedTasks(tasks, tags).reduce((sum, t) => sum + taskSecs(t, timer), 0);
}

/** Seconds per tag id (a task counts under each of its tags) and the seconds of untagged tasks. */
export function secsByTag(
	tasks: Task[],
	tags: Tag[],
	timer: Timer | null = null
): { byTag: Map<string, number>; untagged: number } {
	const byTag = new Map<string, number>();
	let untagged = 0;
	for (const task of countedTasks(tasks, tags)) {
		const secs = taskSecs(task, timer);
		if (task.tagIds.length === 0) untagged += secs;
		for (const id of task.tagIds) byTag.set(id, (byTag.get(id) ?? 0) + secs);
	}
	return { byTag, untagged };
}

/** Tasks grouped by their date key; undated tasks are left out. Depends only on the tasks. */
export function tasksByDate(tasks: Task[]): Map<string, Task[]> {
	const byDate = new Map<string, Task[]>();
	for (const t of tasks) {
		if (t.date) byDate.set(t.date, [...(byDate.get(t.date) ?? []), t]);
	}
	return byDate;
}

/** Summed hours per date key of a `tasksByDate` grouping (the Weekly day column's sum). */
export function dayHours(
	byDate: Map<string, Task[]>,
	tags: Tag[],
	timer: Timer | null = null
): Map<string, number> {
	return new Map([...byDate].map(([date, list]) => [date, sumHours(list, tags, timer)]));
}

/** Total hours, the exact times added up first and then rounded to 15 minutes. */
export function sumHours(tasks: Task[], tags: Tag[], timer: Timer | null = null): number {
	return roundQuarterHours(sumSecs(tasks, tags, timer));
}

/** Done-list lines: tasks with the same title (trimmed, any letter case) become one line. */
export function mergeByTitle(
	tasks: Task[],
	timer: Timer | null = null
): { title: string; hours: number; tagIds: string[] }[] {
	const groups = new Map<string, { title: string; secs: number; tagIds: string[] }>();
	for (const task of tasks) {
		const key = task.title.trim().toLowerCase();
		const group = groups.get(key) ?? { title: task.title.trim(), secs: 0, tagIds: [] };
		group.secs += taskSecs(task, timer);
		for (const id of task.tagIds) if (!group.tagIds.includes(id)) group.tagIds.push(id);
		groups.set(key, group);
	}
	return [...groups.values()]
		.map(({ secs, ...group }) => ({ ...group, hours: roundQuarterHours(secs) }))
		.sort((a, b) => b.hours - a.hours);
}

/** The tags a task (or a merged done-list line) carries, looked up in `tags`; ids with no tag are skipped. */
export function tagsOf(task: Pick<Task, 'tagIds'>, tags: Tag[]): Tag[] {
	return task.tagIds.flatMap((id) => tags.find((t) => t.id === id) ?? []);
}
