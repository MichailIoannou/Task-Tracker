import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	createEdgeHold,
	EXPAND_DELAY_MS,
	EXPAND_STEP_MS,
	EXPAND_TICK_MS,
	expansionSteps
} from './timelineEdgeHold';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(live = true) {
	const onChange = vi.fn();
	const hold = createEdgeHold({ live: () => live, onChange });
	return { hold, onChange };
}

describe('expansionSteps', () => {
	it('is none before the delay, then one per tick', () => {
		expect(expansionSteps(EXPAND_DELAY_MS - 1)).toBe(0);
		expect(expansionSteps(EXPAND_DELAY_MS)).toBe(1);
		expect(expansionSteps(EXPAND_DELAY_MS + EXPAND_TICK_MS)).toBe(2);
	});
});

describe('createEdgeHold', () => {
	it('takes one step off after the delay, and more per tick', () => {
		const { hold, onChange } = setup();
		hold.watch(true);
		vi.advanceTimersByTime(EXPAND_DELAY_MS - 1);
		expect(hold.adjust(1000)).toBe(1000);
		vi.advanceTimersByTime(60);
		expect(hold.adjust(1000)).toBe(1000 - EXPAND_STEP_MS);
		expect(onChange).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(EXPAND_TICK_MS);
		expect(hold.adjust(1000)).toBe(1000 - 2 * EXPAND_STEP_MS);
	});

	it('keeps the bias after leaving the zone, without growing it', () => {
		const { hold } = setup();
		hold.watch(true);
		vi.advanceTimersByTime(EXPAND_DELAY_MS + 60);
		hold.watch(false);
		vi.advanceTimersByTime(5000);
		expect(hold.adjust(0)).toBe(-EXPAND_STEP_MS);
	});

	it('restarts the delay on re-entering the zone', () => {
		const { hold } = setup();
		hold.watch(true);
		vi.advanceTimersByTime(EXPAND_DELAY_MS + 60);
		hold.watch(false);
		hold.watch(true);
		vi.advanceTimersByTime(EXPAND_DELAY_MS - 100);
		expect(hold.adjust(0)).toBe(-EXPAND_STEP_MS);
		vi.advanceTimersByTime(200);
		expect(hold.adjust(0)).toBe(-2 * EXPAND_STEP_MS);
	});

	it('stop forgets the bias and the timer', () => {
		const { hold, onChange } = setup();
		hold.watch(true);
		vi.advanceTimersByTime(EXPAND_DELAY_MS + 60);
		hold.stop();
		expect(hold.adjust(1000)).toBe(1000);
		onChange.mockClear();
		vi.advanceTimersByTime(5000);
		expect(onChange).not.toHaveBeenCalled();
		expect(vi.getTimerCount()).toBe(0);
	});

	it('does not grow while the drag is not live', () => {
		const { hold, onChange } = setup(false);
		hold.watch(true);
		vi.advanceTimersByTime(2000);
		expect(onChange).not.toHaveBeenCalled();
		expect(hold.adjust(5)).toBe(5);
		hold.stop();
	});
});
