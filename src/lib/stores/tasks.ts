import { writable } from 'svelte/store';
import { listen } from '@tauri-apps/api/event';
import { getTags, getTasks } from '$lib/api';
import type { Tag, Task } from '$lib/types';

export const tasks = writable<Task[]>([]);
export const tags = writable<Tag[]>([]);
export const loaded = writable(false);

async function reload() {
	const [t, g] = await Promise.all([getTasks(), getTags()]);
	tasks.set(t);
	tags.set(g);
	loaded.set(true);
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
			listen('tags-changed', reload)
		]);
		await reload();
	})();
	return started;
}
