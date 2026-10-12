import type { Task } from './types';

// The tasks on the Today board for `date`: those dated that day, plus every undated
// task that is not finished (these show on every day the board is viewed).
export function boardTasks(tasks: Task[], date: string): Task[] {
	return tasks.filter((t) => t.date === date || (t.date === null && t.status !== 'done'));
}

// The tasks dated within `days` (the shown week).
export function tasksInWeek(tasks: Task[], days: string[]): Task[] {
	return tasks.filter((t) => days.includes(t.date ?? ''));
}
