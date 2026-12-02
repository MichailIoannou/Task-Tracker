import { listen } from '@tauri-apps/api/event';
import { getTimer } from '$lib/api';
import type { Timer } from '$lib/types';

// Raw: the backend sends a whole new timer each time, which replaces the old one (no deep proxy).
let value = $state.raw<Timer | null>(null);
// A primitive, so whatever reads it re-runs only when the timed task changes, not every tick.
const taskId = $derived(value?.taskId ?? null);

/** The running timer (a task or a break), or null. `timer.current` is reactive. */
export const timer = {
	get current() {
		return value;
	},
	set(next: Timer | null) {
		value = next;
	}
};

/** The id of the task (or break task) being timed; changes only when that changes, not every tick. */
export const runningTaskId = {
	get current() {
		return taskId;
	}
};

let started: Promise<void> | null = null;

// Backend emits timer-tick with the full state after every change, so that one event drives the store.
export function initTimerStore() {
	started ??= (async () => {
		await listen<Timer | null>('timer-tick', (e) => timer.set(e.payload));
		timer.set(await getTimer());
	})();
	return started;
}
