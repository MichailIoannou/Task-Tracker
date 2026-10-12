import { describe, expect, it } from 'vitest';
import { claimAnimation, easeInOut, progressAt, scaled } from './countUp.svelte';

describe('countUp', () => {
	it('eases from 0 to 1, slow at both ends', () => {
		expect(easeInOut(0)).toBe(0);
		expect(easeInOut(0.5)).toBe(0.5);
		expect(easeInOut(1)).toBe(1);
		expect(easeInOut(0.1)).toBeLessThan(0.1);
		expect(easeInOut(0.9)).toBeGreaterThan(0.9);
		expect(easeInOut(-1)).toBe(0);
		expect(easeInOut(2)).toBe(1);
	});
	it('progressAt finishes at the duration', () => {
		expect(progressAt(0, 100)).toBe(0);
		expect(progressAt(100, 100)).toBe(1);
		expect(progressAt(5, 0)).toBe(1);
	});
	it('scaled is exact at 1', () => {
		expect(scaled(3.25, 1)).toBe(3.25);
		expect(scaled(4, 0.5)).toBe(2);
		expect(scaled(4, 0)).toBe(0);
	});
});

describe('claimAnimation', () => {
	const RECENT_ANIMATION_MS = 30 * 60 * 1000;
	const seeded = () => new Map([['day:a', 1000]]);
	it('animates an unseen key', () =>
		expect(claimAnimation('day:b', 5000, seeded(), true)).toBe(true));
	it('skips a key animated within 30 minutes', () =>
		expect(claimAnimation('day:a', 1000 + RECENT_ANIMATION_MS - 1, seeded(), true)).toBe(false));
	it('animates again after 30 minutes', () =>
		expect(claimAnimation('day:a', 1000 + RECENT_ANIMATION_MS, seeded(), true)).toBe(true));
	it('always animates with the setting off', () =>
		expect(claimAnimation('day:a', 2000, seeded(), false)).toBe(true));
	it('does not extend the window when it skips', () => {
		const last = new Map<string, number>();
		expect(claimAnimation('k', 0, last, true)).toBe(true);
		expect(claimAnimation('k', 10 * 60_000, last, true)).toBe(false);
		expect(last.get('k')).toBe(0);
		expect(claimAnimation('k', RECENT_ANIMATION_MS, last, true)).toBe(true);
	});
	it('tracks each day separately: Mon, Tue, Mon, Tue animates twice', () => {
		const last = new Map<string, number>();
		const seq = ['day:mon', 'day:tue', 'day:mon', 'day:tue'];
		expect(seq.map((k, i) => claimAnimation(k, i * 1000, last, true))).toEqual([
			true,
			true,
			false,
			false
		]);
	});
});
