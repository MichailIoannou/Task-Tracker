import { isBreakTask } from './constants';
import type { Tag, Task } from './types';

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
