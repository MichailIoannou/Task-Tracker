import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEdgeHold, EXPAND_TICK_MS, expansionSteps, type HoldSide } from './timelineEdgeHold';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(live = true) {
	const onStep = vi.fn<(side: HoldSide) => void>();
	const hold = createEdgeHold({ live: () => live, onStep });
	return { hold, onStep };
}

describe('expansionSteps', () => {
	it('is none before the first tick, then one per tick', () => {
		expect(expansionSteps(EXPAND_TICK_MS - 1)).toBe(0);
		expect(expansionSteps(EXPAND_TICK_MS)).toBe(1);
		expect(expansionSteps(2 * EXPAND_TICK_MS)).toBe(2);
	});
});

describe('createEdgeHold', () => {
	it('steps once per tick while the pointer stays in the zone', () => {
		const { hold, onStep } = setup();
		hold.watch('start');
		vi.advanceTimersByTime(EXPAND_TICK_MS - 60);
		expect(onStep).not.toHaveBeenCalled();
		vi.advanceTimersByTime(100);
		expect(onStep).toHaveBeenCalledTimes(1);
		expect(onStep).toHaveBeenLastCalledWith('start');
		// More pointer moves inside the zone do not restart the count.
		hold.watch('start');
		vi.advanceTimersByTime(2 * EXPAND_TICK_MS);
		expect(onStep).toHaveBeenCalledTimes(3);
		hold.stop();
	});

	it('stops stepping once the pointer leaves the zone', () => {
		const { hold, onStep } = setup();
		hold.watch('end');
		vi.advanceTimersByTime(EXPAND_TICK_MS + 60);
		hold.watch(null);
		vi.advanceTimersByTime(5000);
		expect(onStep).toHaveBeenCalledTimes(1);
		expect(onStep).toHaveBeenLastCalledWith('end');
		hold.stop();
	});

	it('starts the count again on re-entering the zone or changing sides', () => {
		const { hold, onStep } = setup();
		hold.watch('start');
		vi.advanceTimersByTime(EXPAND_TICK_MS - 100);
		hold.watch(null);
		hold.watch('start');
		vi.advanceTimersByTime(EXPAND_TICK_MS - 100);
		expect(onStep).not.toHaveBeenCalled();
		hold.watch('end');
		vi.advanceTimersByTime(EXPAND_TICK_MS - 100);
		expect(onStep).not.toHaveBeenCalled();
		vi.advanceTimersByTime(160);
		expect(onStep).toHaveBeenCalledTimes(1);
		expect(onStep).toHaveBeenLastCalledWith('end');
		hold.stop();
	});

	it('stop ends the hold and its timer', () => {
		const { hold, onStep } = setup();
		hold.watch('start');
		vi.advanceTimersByTime(EXPAND_TICK_MS + 60);
		hold.stop();
		onStep.mockClear();
		vi.advanceTimersByTime(5000);
		expect(onStep).not.toHaveBeenCalled();
		expect(vi.getTimerCount()).toBe(0);
	});

	it('does not step while the drag is not live', () => {
		const { hold, onStep } = setup(false);
		hold.watch('start');
		vi.advanceTimersByTime(2000);
		expect(onStep).not.toHaveBeenCalled();
		hold.stop();
	});
});
