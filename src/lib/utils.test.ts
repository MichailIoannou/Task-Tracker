import { describe, expect, it } from 'vitest';
import {
	clamp,
	formatTotal,
	formatHM,
	formatMinSec,
	formatSecsHM,
	formatSpent,
	parseDuration,
	overrunHours
} from '$lib/utils';

describe('formatTotal', () => {
	it.each([
		[2.75, '2:45'],
		[1.5, '1:30'],
		[0, ''],
		[0.005, '']
	])('%d -> %s', (h, s) => {
		expect(formatTotal(h)).toBe(s);
	});
});

describe('formatHM', () => {
	it.each([
		[1.25, '1:15'],
		[0, '0:00'],
		[0.05, '0:03'],
		[2, '2:00']
	])('%d h -> %s', (h, s) => {
		expect(formatHM(h)).toBe(s);
	});
});

describe('formatSecsHM', () => {
	it('rounds to the nearest minute, halves up', () => {
		expect(formatSecsHM(4529)).toBe('1:15');
		expect(formatSecsHM(4530)).toBe('1:16');
		expect(formatSecsHM(29)).toBe('0:00');
		expect(formatSecsHM(30)).toBe('0:01');
		expect(formatSecsHM(0)).toBe('0:00');
	});

	it('shows hours past 9 without padding them', () => {
		expect(formatSecsHM(10 * 3600 + 5 * 60)).toBe('10:05');
	});
});

describe('formatSpent', () => {
	it('shows spent of scheduled, each rounded to the nearest minute', () => {
		expect(formatSpent(2400, 4500)).toBe('0:40 of 1:15');
		expect(formatSpent(0, 900)).toBe('0:00 of 0:15');
		expect(formatSpent(4530, 4529.4)).toBe('1:16 of 1:15');
	});
});

describe('formatMinSec', () => {
	it.each([
		[0, '0:00'],
		[75, '1:15'],
		[3599, '59:59'],
		[3600, '1:00:00'],
		[10620, '2:57:00'],
		[10560, '2:56:00']
	])('%d s -> %s', (secs, s) => {
		expect(formatMinSec(secs)).toBe(s);
	});
});

describe('overrunHours', () => {
	it.each([
		[1, 1 / 60],
		[29, 1 / 60],
		[7 * 60, 7 / 60],
		[8 * 60 + 29, 8 / 60],
		[20 * 60 + 30, 21 / 60],
		[45 * 60, 45 / 60]
	])('%i s overrun gives %f h', (secs, hours) => {
		expect(overrunHours(secs)).toBe(hours);
	});
});

describe('parseDuration', () => {
	it.each([
		['1:30', 1.5],
		['0:45', 0.75],
		['1.5', 1.5],
		['1,5', 1.5],
		['90m', 1.5],
		[' 2 ', 2],
		['2h', 2]
	])('%s -> %f', (text, hours) => {
		expect(parseDuration(text)).toBe(hours);
	});
	it.each(['', 'abc', '-1', '-0:30', '1:2:3'])('rejects %j', (text) => {
		expect(parseDuration(text)).toBeNull();
	});
});

describe('clamp', () => {
	it.each([
		[5000, 0, 3600, 3600],
		[-3, 0, 3600, 0],
		[90, 0, 3600, 90],
		[-7, undefined, undefined, -7]
	])('%d within %s..%s -> %d', (n, min, max, expected) => {
		expect(clamp(n, min, max)).toBe(expected);
	});
});
