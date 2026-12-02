import type { Task } from './types';

/** The days of the shown week that get a column: those with at least one task dated on them, plus
 * today. A week with no task at all keeps every day, so there is always somewhere to drop a task. */
export function shownWeekDays(days: string[], tasks: Task[], today: string): string[] {
	const used = new Set(tasks.map((t) => t.date));
	const shown = days.filter((d) => used.has(d) || d === today);
	return shown.length > 0 && tasks.some((t) => days.includes(t.date ?? '')) ? shown : days;
}

/** The grid the Weekly day columns and the statistics' per-day row share, so the two line up: one
 * column below `sm`, two below `lg`, four below `xl`, then one per shown day (`weekGridStyle`). */
export const WEEK_GRID_CLASS =
	'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[repeat(var(--week-cols),minmax(0,1fr))]';

/** The inline style giving `WEEK_GRID_CLASS` its column count at `xl`. */
export function weekGridStyle(count: number): string {
	return `--week-cols: ${Math.max(1, count)}`;
}
