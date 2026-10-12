import { writable } from 'svelte/store';
import { startOfWeek, todayKey } from '$lib/dates';
import type { TaskStatus } from '$lib/types';

// View state of the phone screens. Module-level, so it survives navigating to a task and back
// (the hardware back button) while the app is open, and is not a history entry.

/** The status tab shown on Today. */
export const todayStatus = writable<TaskStatus>('todo');

/** The week shown on Weekly, and the day the user picked in it (null: the default day). */
export const weekStart = writable(startOfWeek(todayKey()));
export const weekPicked = writable<string | null>(null);

/** The month grid's first of month and the selected date on Calendar. */
export const calendarSelected = writable(todayKey());
export const calendarMonth = writable(todayKey().slice(0, 8) + '01');

/** The day shown on Today (a date key); null follows the current day. Other days hide the tracking buttons. */
export const todayDay = writable<string | null>(null);
