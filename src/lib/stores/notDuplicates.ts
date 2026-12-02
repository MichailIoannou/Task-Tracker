import { writable } from 'svelte/store';
import { pairKey } from '$lib/crossDay';

/**
 * Pairs of task names the user marked "not a duplicate" on the Tasks view (`pairKey`s). Kept in
 * this window's localStorage: a view preference, not part of the data file.
 */
const KEY = 'notDuplicates';

function load(): Set<string> {
	try {
		const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
		return new Set(raw ? (JSON.parse(raw) as string[]) : []);
	} catch {
		return new Set();
	}
}

export const notDuplicates = writable<ReadonlySet<string>>(load());

export function markNotDuplicate(a: string, b: string) {
	notDuplicates.update((set) => {
		const next = new Set(set).add(pairKey(a, b));
		try {
			localStorage.setItem(KEY, JSON.stringify([...next]));
		} catch {
			// Storage full or unavailable: the dismissal lasts until the window closes.
		}
		return next;
	});
}
