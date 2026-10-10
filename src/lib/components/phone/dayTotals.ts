import { sumHours } from '$lib/totals';
import type { Tag, Task } from '$lib/types';

/** Summed hours per date key, the same sum as the Weekly view's day column. */
export function dayTotals(
	tasks: Task[],
	tags: Tag[],
	runningId: string | null
): Map<string, number> {
	const byDate = new Map<string, Task[]>();
	for (const t of tasks) {
		if (t.date) byDate.set(t.date, [...(byDate.get(t.date) ?? []), t]);
	}
	return new Map([...byDate].map(([date, list]) => [date, sumHours(list, tags, runningId)]));
}
