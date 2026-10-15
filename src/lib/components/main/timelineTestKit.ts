import type { TimelineBlock } from '$lib/timeline';

/** Shared fixtures of the timeline drag and placing tests: a day with the strip 09:00 to now (12:00) over `WIDTH` px. */
export const at = (h: number, m = 0) => new Date(2026, 9, 9, h, m).getTime();
export const NOW = at(12);
export const WIDTH = 1500; // 09:00 to 12:00 = 180 min: 8.33 px per minute

export const block = (taskId: string, start: number, end: number): TimelineBlock => ({
	taskId,
	title: taskId,
	start,
	end,
	isBreak: false,
	running: false,
	solidEnd: end,
	colorClass: ''
});
