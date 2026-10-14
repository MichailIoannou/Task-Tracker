import { get } from 'svelte/store';
import { createTask, startTimer } from '$lib/api';
import { todayKey } from '$lib/dates';
import { timer } from '$lib/stores/timer';
import type { Task } from '$lib/types';
import { newTaskTiming } from '$lib/tracking';

/** A typed title becomes a task for today, In Progress, with its timer started at once. */
export async function startNewTask(title: string, tagIds: string[]): Promise<Task> {
	const { overrunSecs, duration } = newTaskTiming(get(timer));
	const task = await createTask({
		title,
		date: todayKey(),
		duration,
		status: 'in-progress',
		tagIds
	});
	await startTimer(task, overrunSecs);
	return task;
}

/** Submits typed text: nothing for blank text, else `onStart(title)` runs first, then the task is started with `tagIds`. */
export async function submitNewTask(
	text: string,
	onStart?: (title: string) => void,
	tagIds: string[] = []
): Promise<Task | undefined> {
	const title = text.trim();
	if (!title) return;
	onStart?.(title);
	return startNewTask(title, tagIds);
}
