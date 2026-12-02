import { today } from '$lib/stores/today.svelte';
import { listen } from '@tauri-apps/api/event';
import { getDay } from '$lib/api';
import type { DayTracker } from '$lib/types';

let value = $state.raw<DayTracker | null>(null);

/** Today's day tracker (null before the day is started). `day.current` is reactive. */
export const day = {
	get current() {
		return value;
	},
	set(next: DayTracker | null) {
		value = next;
	}
};

let started: Promise<void> | null = null;

export function initDayStore() {
	started ??= (async () => {
		await listen<DayTracker | null>('day-changed', (e) => day.set(e.payload));
		day.set(await getDay());
		// The backend only returns a tracker dated today, so re-fetch after midnight. The effect
		// lives as long as the app (a root, as the store subscription it replaces did).
		let last: string | null = null;
		$effect.root(() => {
			$effect(() => {
				const key = today.current;
				if (last !== null && key !== last) getDay().then((d) => day.set(d));
				last = key;
			});
		});
	})();
	return started;
}
