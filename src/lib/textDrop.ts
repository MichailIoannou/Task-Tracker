import { createTag, createTask } from '$lib/api';
import { parseTasks, type TaskLine } from '$lib/taskText';
import type { NewTask, TaskStatus } from '$lib/types';

/** The distinct tag names used by `lines` (compared ignoring case), in order of first use. */
export function tagNamesIn(lines: TaskLine[]): string[] {
	const seen = new Map<string, string>();
	for (const line of lines)
		for (const name of line.tags)
			if (!seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
	return [...seen.values()];
}

/** The task a line describes in a zone; `tagIds` maps lower-cased tag names to ids. */
export function toNewTask(
	line: TaskLine,
	status: TaskStatus,
	date: string | null,
	tagIds: Map<string, string>
): NewTask {
	return {
		title: line.title,
		date,
		duration: line.duration,
		status,
		tagIds: line.tags.flatMap((name) => tagIds.get(name.toLowerCase()) ?? [])
	};
}

/** Creates one task per line of `text` with the zone's status and date, in order; makes missing tags first. */
export async function createTasksFromText(
	text: string,
	status: TaskStatus,
	date: string | null
): Promise<void> {
	const lines = parseTasks(text);
	if (!lines.length) return;
	// The backend returns the existing tag for a known name (ignoring case), so this reuses tags too.
	const tagIds = new Map<string, string>();
	for (const name of tagNamesIn(lines)) tagIds.set(name.toLowerCase(), (await createTag(name)).id);
	for (const line of lines) await createTask(toNewTask(line, status, date, tagIds));
}
