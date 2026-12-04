import { describe, expect, it } from 'vitest';
import { foldedWeekDays, weekGridStyle } from './weekGrid';
import type { Task } from './types';

const t = (id: string, date: string | null) => ({ id, date }) as Task;

// Monday 2026-10-12 to Sunday 2026-10-18.
const week = Array.from({ length: 7 }, (_, i) => `2026-10-${12 + i}`);
const [sat, sun] = week.slice(5);

describe('foldedWeekDays', () => {
	it('folds an empty weekend', () => {
		expect([...foldedWeekDays(week, [t('a', '2026-10-14')], '2026-10-14')]).toEqual([sat, sun]);
	});
	it('never folds Monday to Friday, even in an empty week', () => {
		expect([...foldedWeekDays(week, [], '2026-01-01')]).toEqual([sat, sun]);
	});
	it('keeps a weekend day with a task', () => {
		expect([...foldedWeekDays(week, [t('a', sun)], '2026-01-01')]).toEqual([sat]);
	});
	it('keeps today', () => {
		expect([...foldedWeekDays(week, [], sat)]).toEqual([sun]);
	});
	it('ignores tasks dated outside the week and undated ones', () => {
		expect([...foldedWeekDays(week, [t('a', '2026-10-24'), t('b', null)], '2026-01-01')]).toEqual([
			sat,
			sun
		]);
	});
});

describe('weekGridStyle', () => {
	it('gives full days a share of the width and folded days a narrow strip', () => {
		expect(weekGridStyle(week.slice(4), new Set([sun]))).toBe(
			'--week-cols: minmax(0,1fr) minmax(0,1fr) 3rem'
		);
	});
	it('never has no columns', () => {
		expect(weekGridStyle([], new Set())).toBe('--week-cols: minmax(0,1fr)');
	});
});
