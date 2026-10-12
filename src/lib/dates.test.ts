import { describe, expect, it } from 'vitest';
import {
	addDays,
	addMonths,
	addMonthsKeepDay,
	clock,
	formatDate,
	fromDateKey,
	monthGrid,
	msUntilNextMidnight,
	startOfWeek,
	toDateKey
} from '$lib/dates';

describe('toDateKey', () => {
	it.each([
		[new Date(2026, 0, 5), '2026-01-05'],
		[new Date(2026, 11, 31), '2026-12-31'],
		[new Date(2026, 8, 9, 23, 59, 59), '2026-09-09']
	])('%s -> %s', (date, key) => {
		expect(toDateKey(date)).toBe(key);
	});
});

describe('fromDateKey', () => {
	it('parses at local midnight', () => {
		const d = fromDateKey('2026-03-07');
		expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 2, 7]);
		expect([d.getHours(), d.getMinutes(), d.getSeconds()]).toEqual([0, 0, 0]);
	});
	it.each(['2026-01-01', '2028-02-29', '2026-12-31'])('round trips %s', (key) => {
		expect(toDateKey(fromDateKey(key))).toBe(key);
	});
});

describe('addDays', () => {
	it.each([
		['2026-01-30', 3, '2026-02-02'],
		['2026-12-30', 3, '2027-01-02'],
		['2026-03-01', -1, '2026-02-28'],
		['2026-01-01', -1, '2025-12-31'],
		['2028-02-28', 1, '2028-02-29'],
		['2028-02-29', 1, '2028-03-01'],
		['2026-05-10', 0, '2026-05-10']
	])('%s %i -> %s', (key, n, expected) => {
		expect(addDays(key, n)).toBe(expected);
	});
});

describe('startOfWeek', () => {
	it.each([
		['2026-10-05', '2026-10-05'], // Monday
		['2026-10-11', '2026-10-05'], // Sunday
		['2026-10-08', '2026-10-05'], // Thursday
		['2026-10-10', '2026-10-05'], // Saturday
		['2027-01-01', '2026-12-28'] // across year boundary
	])('%s -> %s', (key, monday) => {
		expect(startOfWeek(key)).toBe(monday);
	});
});

describe('formatDate', () => {
	it('returns a non-empty string', () => {
		expect(formatDate('2026-10-08', { month: 'short', day: 'numeric' }).length).toBeGreaterThan(0);
	});
});

describe('msUntilNextMidnight', () => {
	it('is one second just before midnight', () => {
		expect(msUntilNextMidnight(new Date(2026, 5, 9, 23, 59, 59))).toBe(1000);
	});

	it('is a full day at exactly midnight', () => {
		expect(msUntilNextMidnight(new Date(2026, 5, 9, 0, 0, 0))).toBe(24 * 60 * 60 * 1000);
	});
});

describe('addMonths', () => {
	it.each([
		['2026-10-15', 1, '2026-11-01'],
		['2026-12-31', 1, '2027-01-01'],
		['2026-01-31', -1, '2025-12-01'],
		['2026-03-31', 0, '2026-03-01']
	])('%s %+d -> %s', (key, delta, expected) => {
		expect(addMonths(key, delta)).toBe(expected);
	});
});

describe('monthGrid', () => {
	it('is six Monday-first weeks covering the month', () => {
		const days = monthGrid('2026-10-15');
		expect(days).toHaveLength(42);
		expect(days[0]).toBe('2026-09-28');
		expect(days[41]).toBe('2026-11-08');
		expect(days).toContain('2026-10-31');
	});
	it('starts on the 1st when it is a Monday', () => {
		expect(monthGrid('2026-06-20')[0]).toBe('2026-06-01');
	});
});

describe('addMonthsKeepDay', () => {
	it.each([
		['2026-10-15', 1, '2026-11-15'],
		['2026-01-31', 1, '2026-02-28'],
		['2028-01-31', 1, '2028-02-29'],
		['2026-03-31', -1, '2026-02-28'],
		['2026-12-10', 1, '2027-01-10']
	])('%s %+d -> %s', (key, delta, expected) => {
		expect(addMonthsKeepDay(key, delta)).toBe(expected);
	});
});

describe('clock', () => {
	it('is the local HH:MM of a Date or of milliseconds', () => {
		const d = new Date(2026, 0, 5, 9, 7, 30);
		expect(clock(d)).toBe('09:07');
		expect(clock(d.getTime())).toBe('09:07');
	});
});
