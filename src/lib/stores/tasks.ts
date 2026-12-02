import { get, writable } from 'svelte/store';
import { listen } from '@tauri-apps/api/event';
import { getHiddenTitles, getTags, getTasks, updateTask } from '$lib/api';
import type { Tag, Task } from '$lib/types';

export const tasks = writable<Task[]>([]);
export const tags = writable<Tag[]>([]);
/** Title keys (`normalizeTitle`) of the cross-day tasks hidden from autocomplete. */
export const hiddenTitles = writable<string[]>([]);
export const loaded = writable(false);

async function reload() {
	const [t, g, h] = await Promise.all([getTasks(), getTags(), getHiddenTitles()]);
	tasks.set(t);
	tags.set(g);
	hiddenTitles.set(h);
	loaded.set(true);
}

/** Saves a task's description. Takes the id, not the task: an editor saves once more as it closes, when its `task` prop is already the next one. */
export function saveDescription(id: string, description: string) {
	const t = get(tasks).find((t) => t.id === id);
	if (t) updateTask({ ...t, description });
}

/** Saves a task with `changes` applied. */
export function patchTask(task: Task, changes: Partial<Task>) {
	return updateTask({ ...task, ...changes });
}

let started: Promise<void> | null = null;

// Stores change only through these loads and events, so every window shares one update path.
export function initTaskStores() {
	started ??= (async () => {
		await Promise.all([
			listen<Task>('task-created', (e) => tasks.update((l) => [...l, e.payload])),
			listen<Task>('task-updated', (e) =>
				tasks.update((l) => l.map((t) => (t.id === e.payload.id ? e.payload : t)))
			),
			listen<string>('task-deleted', (e) =>
				tasks.update((l) => l.filter((t) => t.id !== e.payload))
			),
			listen<string[]>('tasks-reordered', (e) =>
				tasks.update((l) => {
					const byId = new Map(l.map((t) => [t.id, t]));
					const ordered = e.payload.flatMap((id) => byId.get(id) ?? []);
					// Keep any task this window has not heard of yet rather than dropping it.
					const known = new Set(e.payload);
					return [...ordered, ...l.filter((t) => !known.has(t.id))];
				})
			),
			listen<string[]>('hidden-titles-changed', (e) => hiddenTitles.set(e.payload)),
			listen('tags-changed', reload)
		]);
		await reload();
	})();
	return started;
}
