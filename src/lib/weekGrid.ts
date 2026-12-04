import type { Task } from './types';

/** The width of a folded (empty weekend) day in the Weekly grid. */
const FOLDED_WIDTH = '3rem';

/** The days of the shown week that fold into a narrow strip: an empty Saturday or Sunday that is not
 * today. Monday to Friday always keep a full column, empty or not, so the columns do not change
 * width from week to week. `days` is the week, Monday first. */
export function foldedWeekDays(days: string[], tasks: Task[], today: string): Set<string> {
	const used = new Set(tasks.map((t) => t.date));
	return new Set(days.slice(5).filter((d) => !used.has(d) && d !== today));
}

/** The grid the Weekly day columns and the statistics' per-day row share, so the two line up: one
 * column below `sm`, two below `lg`, four below `xl`, then one per day (`weekGridStyle`). Folded
 * days are hidden below `xl`, where the columns wrap anyway. */
export const WEEK_GRID_CLASS =
	'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[var(--week-cols)]';

/** The inline style giving `WEEK_GRID_CLASS` its columns at `xl`: full days share the width, folded
 * ones are narrow strips. */
export function weekGridStyle(days: string[], folded: Set<string>): string {
	const columns = days.map((d) => (folded.has(d) ? FOLDED_WIDTH : 'minmax(0,1fr)'));
	return `--week-cols: ${columns.join(' ') || 'minmax(0,1fr)'}`;
}
