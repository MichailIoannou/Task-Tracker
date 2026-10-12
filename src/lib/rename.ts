import { get, writable } from 'svelte/store';
import { findDayTwin, mergeTasks, updateTask } from '$lib/api';
import type { Task } from '$lib/types';

/** The open "merge with the same-named task?" question: set by `renameTask`, answered by `MergePrompt`. */
export const mergePrompt = writable<{
	title: string;
	twin: Task;
	answer: (yes: boolean) => void;
} | null>(null);

/**
 * Renames `task` to `title`. A day's task names are unique, so when another task of the day already has that
 * name the user is asked first: yes merges that task into this one (stretches, descriptions, tags), no leaves
 * everything as is. Resolves to whether the rename happened.
 */
export async function renameTask(task: Task, title: string): Promise<boolean> {
	const twin = await findDayTwin(task.id, title);
	if (twin) {
		get(mergePrompt)?.answer(false);
		const yes = await new Promise<boolean>((resolve) => {
			mergePrompt.set({
				title,
				twin,
				answer: (v) => {
					mergePrompt.set(null);
					resolve(v);
				}
			});
		});
		if (!yes) return false;
		task = await mergeTasks(task.id, twin.id);
	}
	await updateTask({ ...task, title });
	return true;
}

/** The title to save for an edited `input`: trimmed, or null when it is empty or unchanged from `current`. */
export function titleEdit(current: string, input: string): string | null {
	const next = input.trim();
	return next === '' || next === current ? null : next;
}

/** Commits a title field's edit: renames `task`, or puts its title back when the edit is empty, unchanged or refused. */
export function commitTitle(task: Task, el: HTMLInputElement) {
	const title = titleEdit(task.title, el.value);
	if (title === null) el.value = task.title;
	else
		void renameTask(task, title).then((done) => {
			if (!done) el.value = task.title;
		});
}
