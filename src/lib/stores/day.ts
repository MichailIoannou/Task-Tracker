import { writable } from 'svelte/store';
import { today } from '$lib/stores/today';
import { listen } from '@tauri-apps/api/event';
import { getDay } from '$lib/api';
import type { DayTracker } from '$lib/types';

export const day = writable<DayTracker | null>(null);

let started: Promise<void> | null = null;

export function initDayStore() {
	started ??= (async () => {
		await listen<DayTracker | null>('day-changed', (e) => day.set(e.payload));
		day.set(await getDay());
		// The backend only returns a tracker dated today, so re-fetch after midnight.
		let last: string | null = null;
		today.subscribe(async (key) => {
			if (last !== null && key !== last) day.set(await getDay());
			last = key;
		});
	})();
	return started;
}
