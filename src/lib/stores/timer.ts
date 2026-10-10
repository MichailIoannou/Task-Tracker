import { derived, writable } from 'svelte/store';
import { listen } from '@tauri-apps/api/event';
import { getTimer } from '$lib/api';
import type { Timer } from '$lib/types';

export const timer = writable<Timer | null>(null);

/** The id of the task (or break task) being timed; changes only when that changes, not every tick. */
export const runningTaskId = derived(timer, ($t) => $t?.taskId ?? null);

let started: Promise<void> | null = null;

// Backend emits timer-tick with the full state after every change, so that one event drives the store.
export function initTimerStore() {
	started ??= (async () => {
		await listen<Timer | null>('timer-tick', (e) => timer.set(e.payload));
		timer.set(await getTimer());
	})();
	return started;
}
