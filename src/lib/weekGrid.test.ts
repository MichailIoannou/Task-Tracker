import { describe, expect, it } from 'vitest';
import { shownWeekDays, weekGridStyle } from './weekGrid';
import type { Task } from './types';

const t = (id: string, date: string | null) => ({ id, date }) as Task;

// Monday 2026-10-12 to Sunday 2026-10-18.
const week = Array.from({ length: 7 }, (_, i) => `2026-10-${12 + i}`);

describe('shownWeekDays', () => {
	it('hides the weekend when only weekdays have tasks', () => {
		const tasks = week.slice(0, 5).map((d, i) => t(String(i), d));
		expect(shownWeekDays(week, tasks, '2026-10-14')).toEqual(week.slice(0, 5));
	});
	it('keeps today even when it has no task', () => {
		expect(shownWeekDays(week, [t('a', '2026-10-12')], '2026-10-17')).toEqual([
			'2026-10-12',
			'2026-10-17'
		]);
	});
	it('keeps every day of a week with no task', () => {
		expect(shownWeekDays(week, [], '2026-10-14')).toEqual(week);
		expect(shownWeekDays(week, [], '2026-01-01')).toEqual(week);
	});
	it('ignores tasks dated outside the week', () => {
		expect(shownWeekDays(week, [t('a', '2026-10-19')], '2026-01-01')).toEqual(week);
		expect(shownWeekDays(week, [t('a', '2026-10-19'), t('b', '2026-10-13')], '2026-01-01')).toEqual(
			['2026-10-13']
		);
	});
	it('ignores undated tasks', () => {
		expect(shownWeekDays(week, [t('a', null)], '2026-01-01')).toEqual(week);
		expect(shownWeekDays(week, [t('a', null), t('b', '2026-10-15')], '2026-01-01')).toEqual([
			'2026-10-15'
		]);
	});
	it('keeps the week order', () => {
		const tasks = [t('a', '2026-10-16'), t('b', '2026-10-12')];
		expect(shownWeekDays(week, tasks, '2026-10-14')).toEqual([
			'2026-10-12',
			'2026-10-14',
			'2026-10-16'
		]);
	});
});

describe('weekGridStyle', () => {
	it('sets the column count, never below one', () => {
		expect(weekGridStyle(5)).toBe('--week-cols: 5');
		expect(weekGridStyle(0)).toBe('--week-cols: 1');
	});
});
