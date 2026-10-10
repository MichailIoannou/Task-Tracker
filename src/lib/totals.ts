import type { Tag, Task, Timer } from '$lib/types';

/** Seconds a task counts for: the exact tracked time, or its duration (the plan) if it was never
 * tracked or is being timed now (`runningId`), when its duration is the plan. Not `spentSecs`, which
 * never falls back to the plan. */
export function taskSecs(task: Task, runningId: string | null = null): number {
	return task.tracked && task.id !== runningId
		? task.trackedSecs
		: Math.round(task.duration * 3600);
}

/** Seconds tracked on a task: the timer's live count while it is being timed, else the stored time. Not
 * `taskSecs`, which falls back to the planned duration when nothing is tracked. */
export function spentSecs(task: Task, timer: Timer | null): number {
	return timer && !timer.isBreak && timer.taskId === task.id ? timer.elapsedSecs : task.trackedSecs;
}

/** Hours rounded to the nearest 15 minutes. */
export function roundQuarterHours(secs: number): number {
	return Math.round(secs / 900) / 4;
}

/** Total seconds, exact; tasks carrying a tag whose Track is off (like Break) are left out. */
export function sumSecs(tasks: Task[], tags: Tag[], runningId: string | null = null): number {
	const untracked = new Set(tags.filter((t) => !t.track).map((t) => t.id));
	return tasks
		.filter((t) => !t.tagIds.some((id) => untracked.has(id)))
		.reduce((sum, t) => sum + taskSecs(t, runningId), 0);
}

/** Total hours, the exact times added up first and then rounded to 15 minutes. */
export function sumHours(tasks: Task[], tags: Tag[], runningId: string | null = null): number {
	return roundQuarterHours(sumSecs(tasks, tags, runningId));
}

/** Done-list lines: tasks with the same title (trimmed, any letter case) become one line. */
export function mergeByTitle(
	tasks: Task[],
	runningId: string | null = null
): { title: string; hours: number; tagIds: string[] }[] {
	const groups = new Map<string, { title: string; secs: number; tagIds: string[] }>();
	for (const task of tasks) {
		const key = task.title.trim().toLowerCase();
		const group = groups.get(key) ?? { title: task.title.trim(), secs: 0, tagIds: [] };
		group.secs += taskSecs(task, runningId);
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
