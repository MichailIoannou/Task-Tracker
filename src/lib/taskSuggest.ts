import { isBreakTask } from '$lib/constants';
import type { Tag, Task } from '$lib/types';

/** Case- and spacing-insensitive form of a title, for comparing names. */
export function normalizeTitle(title: string): string {
	return title.trim().replace(/\s+/g, ' ').toLowerCase();
}

const stamp = (t: Task) => Date.parse(t.updatedAt) || 0;

/** Past tasks worth suggesting: one per distinct name (the most recently updated), newest first, never a break. */
export function pastTasks(tasks: Task[], tags: Tag[]): Task[] {
	const seen = new Set<string>();
	const out: Task[] = [];
	for (const task of [...tasks].sort((a, b) => stamp(b) - stamp(a))) {
		const key = normalizeTitle(task.title);
		if (!key || seen.has(key) || isBreakTask(task, tags)) continue;
		seen.add(key);
		out.push(task);
	}
	return out;
}

/** `past` without the names hidden from autocomplete (`hidden` holds `normalizeTitle` keys). */
export function withoutHidden(past: Task[], hidden: readonly string[]): Task[] {
	if (!hidden.length) return past;
	const keys = new Set(hidden);
	return past.filter((t) => !keys.has(normalizeTitle(t.title)));
}

/** Past tasks whose name resembles `query`: names starting with it first, then names containing it, newest first within each. */
export function suggestTasks(past: Task[], query: string, limit = 5): Task[] {
	const needle = normalizeTitle(query);
	if (!needle) return [];
	const starts: Task[] = [];
	const contains: Task[] = [];
	for (const task of past) {
		const name = normalizeTitle(task.title);
		if (name.startsWith(needle)) starts.push(task);
		else if (name.includes(needle)) contains.push(task);
	}
	return [...starts, ...contains].slice(0, limit);
}

/** The past task named exactly `title` (ignoring case and spacing), if any. */
export function exactPastTask(past: Task[], title: string): Task | undefined {
	const needle = normalizeTitle(title);
	return needle ? past.find((t) => normalizeTitle(t.title) === needle) : undefined;
}

/** The ids of `task`'s tags that still exist. */
export function existingTagIds(task: Task | undefined, tags: Tag[]): string[] {
	return task ? task.tagIds.filter((id) => tags.some((t) => t.id === id)) : [];
}
