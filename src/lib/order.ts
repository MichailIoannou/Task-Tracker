import type { Task, Timer } from '$lib/types';
import { taskSpans } from '$lib/timeline';

/**
 * When a task was first tracked, in epoch milliseconds: its earliest saved stretch, or the open stretch
 * of the task being timed right now. `null` for a task never timed (and for old tracked time, which has
 * no start).
 */
export function firstStart(task: Task, timer: Timer | null, now: number): number | null {
	const starts = taskSpans(task, timer, now)
		.map((s) => s.start)
		.filter(Number.isFinite);
	return starts.length ? Math.min(...starts) : null;
}

/**
 * The order of one status group: tasks with a start time first, by first start (ties keep their given
 * order); then the others in the order given, which is the manual order. Returns a new array.
 */
export function chronological(tasks: Task[], timer: Timer | null = null, now = Date.now()): Task[] {
	const keyed = tasks.map((task, i) => ({ task, i, start: firstStart(task, timer, now) }));
	keyed.sort((a, b) => {
		if (a.start !== null && b.start !== null) return a.start - b.start || a.i - b.i;
		if (a.start !== null) return -1;
		if (b.start !== null) return 1;
		return a.i - b.i;
	});
	return keyed.map((k) => k.task);
}

/** How many leading tasks of a `chronological` list have a start time. */
export function timedCount(tasks: Task[], timer: Timer | null = null, now = Date.now()): number {
	return tasks.filter((t) => firstStart(t, timer, now) !== null).length;
}
