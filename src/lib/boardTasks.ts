import { isBreakTask } from './constants';
import { chronological } from './order';
import type { Tag, Task, Timer } from './types';

// The tasks on the Today board for `date`: those dated that day, plus every undated
// task that is not finished (these show on every day the board is viewed).
export function boardTasks(tasks: Task[], date: string): Task[] {
	return tasks.filter((t) => t.date === date || (t.date === null && t.status !== 'done'));
}

// The tasks dated within `days` (the shown week).
export function tasksInWeek(tasks: Task[], days: string[]): Task[] {
	return tasks.filter((t) => days.includes(t.date ?? ''));
}

// The tasks a task's view shows as one: a dated break shows every break of its day (each break is a
// task of its own, the Weekly tab shows a past day's as one card), any other task only itself.
export function shownTogether(task: Task, tasks: Task[], tags: Tag[]): Task[] {
	if (task.date === null || !isBreakTask(task, tags)) return [task];
	return tasks.filter((t) => t.date === task.date && isBreakTask(t, tags));
}

/**
 * A day's tasks with its breaks drawn as one "Breaks" card (the Weekly tab's past days, every day of
 * the Calendar tab). `combine` says whether this day's breaks are combined at all; a running break
 * stays its own card. `taken` are the combined breaks with tracked time (chronological; the card
 * opens the first, whose view shows them all, `shownTogether`) and `secs` their time; `listed` are
 * the other tasks, without breaks that have no time (only planned, or cut at once) unless running.
 */
export function splitBreaks(
	tasks: Task[],
	tags: Tag[],
	timer: Timer | null,
	combine: boolean
): { listed: Task[]; taken: Task[]; secs: number } {
	const running = (t: Task) => timer?.taskId === t.id;
	const combined = combine
		? chronological(
				tasks.filter((t) => isBreakTask(t, tags) && !running(t)),
				timer
			)
		: [];
	const taken = combined.filter((t) => t.trackedSecs > 0);
	return {
		taken,
		secs: taken.reduce((sum, t) => sum + t.trackedSecs, 0),
		listed: tasks.filter(
			(t) => !combined.includes(t) && !(t.trackedSecs === 0 && !running(t) && isBreakTask(t, tags))
		)
	};
}
