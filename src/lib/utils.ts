import { QUARTER } from '$lib/timelineRules';

export { cn } from 'cn';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WithoutChild<T> = T extends { child?: any } ? Omit<T, 'child'> : T;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WithoutChildren<T> = T extends { children?: any } ? Omit<T, 'children'> : T;
export type WithoutChildrenOrChild<T> = WithoutChildren<WithoutChild<T>>;
export type WithElementRef<T, U extends HTMLElement = HTMLElement> = T & { ref?: U | null };

/** A group or day total as h:mm (2.75 is "2:45"), or nothing when it rounds to zero. */
export function formatTotal(hours: number): string {
	return Math.round(hours * 60) > 0 ? formatHM(hours) : '';
}

/** Clock-style hours for a single task: 1.25 is "1:15". */
export function formatHM(hours: number): string {
	const total = Math.round(hours * 60);
	return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Clock-style time for seconds, rounded to the nearest minute: 4530 is "1:16". */
export function formatSecsHM(secs: number): string {
	return formatHM(Math.round(secs / 60) / 60);
}

/** "spent of scheduled" for a task, both rounded to the nearest minute: "0:40 of 1:15". */
export function formatSpent(spentSecs: number, scheduledSecs: number): string {
	return `${formatSecsHM(spentSecs)} of ${formatSecsHM(scheduledSecs)}`;
}

/** Clock-style minutes:seconds for the timer popup: 75 secs is "1:15"; an hour or more is "H:MM:SS": 10620 is "2:57:00". */
export function formatMinSec(secs: number): string {
	if (secs >= 3600) {
		const rest = secs % 3600;
		return `${Math.floor(secs / 3600)}:${String(Math.floor(rest / 60)).padStart(2, '0')}:${String(rest % 60).padStart(2, '0')}`;
	}
	return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
}

/** Seconds in a quarter hour: the grain of durations and of a break's bar. */
export const QUARTER_SECS = QUARTER / 1000;

/** Hours for the overrun rounded to the nearest minute, at least one minute. */
export function overrunHours(overrunSecs: number): number {
	return Math.max(1, Math.round(overrunSecs / 60)) / 60;
}

/** Parses "1:30", "1.5", "1,5" or "90m" into decimal hours; null when unparseable or negative. */
export function parseDuration(text: string): number | null {
	const s = text.trim().toLowerCase();
	let m: RegExpMatchArray | null;
	if ((m = s.match(/^(\d+):(\d{1,2})$/))) return Number(m[1]) + Number(m[2]) / 60;
	if ((m = s.match(/^(\d+(?:[.,]\d+)?)\s*m(?:in)?$/))) return Number(m[1].replace(',', '.')) / 60;
	if ((m = s.match(/^(\d+(?:[.,]\d+)?)\s*h?$/))) return Number(m[1].replace(',', '.'));
	return null;
}

/** `n` held between `min` and `max` (either may be left out). */
export function clamp(n: number, min = -Infinity, max = Infinity): number {
	return Math.min(max, Math.max(min, n));
}
