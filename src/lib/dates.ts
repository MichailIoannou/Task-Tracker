// Date keys are local 'YYYY-MM-DD' strings; parse them at local midnight, not UTC.
export function toDateKey(date: Date): string {
	const m = String(date.getMonth() + 1).padStart(2, '0');
	const d = String(date.getDate()).padStart(2, '0');
	return `${date.getFullYear()}-${m}-${d}`;
}

export function fromDateKey(key: string): Date {
	const [y, m, d] = key.split('-').map(Number);
	return new Date(y, m - 1, d);
}

/** Local 24-hour `HH:MM` of a time. */
export function clock(t: Date | number): string {
	const d = new Date(t);
	return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const todayKey = () => toDateKey(new Date());

/** Milliseconds from `now` to the next local midnight (calendar-based, so DST days are correct). */
export function msUntilNextMidnight(now: Date): number {
	return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
}

export function addDays(key: string, days: number): string {
	const date = fromDateKey(key);
	date.setDate(date.getDate() + days);
	return toDateKey(date);
}

/** The Monday of the week containing `key`. */
export function startOfWeek(key: string): string {
	const mondayOffset = (fromDateKey(key).getDay() + 6) % 7;
	return addDays(key, -mondayOffset);
}

export function formatDate(key: string, options: Intl.DateTimeFormatOptions): string {
	return fromDateKey(key).toLocaleDateString(undefined, options);
}

/** The first of the month `delta` months from the one containing `key`. */
export function addMonths(key: string, delta: number): string {
	const [y, m] = key.split('-').map(Number);
	return toDateKey(new Date(y, m - 1 + delta, 1));
}

/** The 42 days (six weeks, Monday first) shown for the month containing `key`. */
export function monthGrid(key: string): string[] {
	const start = startOfWeek(key.slice(0, 8) + '01');
	return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/** `delta` months from `key`, keeping the day of the month (shortened to fit: Jan 31 + 1 is Feb 28). */
export function addMonthsKeepDay(key: string, delta: number): string {
	const first = addMonths(key, delta);
	const lastDay = Number(addDays(addMonths(first, 1), -1).slice(8));
	return first.slice(0, 8) + String(Math.min(Number(key.slice(8)), lastDay)).padStart(2, '0');
}
