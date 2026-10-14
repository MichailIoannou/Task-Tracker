import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shownEnd, type TimelineLayout } from '$lib/timeline';
import { createEdgeExpand } from './timelineEdgeExpand.svelte';
import { EXPAND_TICK_MS } from './timelineEdgeHold';

const at = (h: number, m = 0) => new Date(2026, 9, 9, h, m).getTime();
// A zoomed strip: 09:00 to 14:00 at 10 px per minute, in a viewport 1000 px wide at viewport x 100.
const layout = { origin: at(9), pxPerMin: 10, contentWidth: 3000 } as TimelineLayout;
const VIEW_LEFT = 100;
const VIEW_WIDTH = 1000;
const MAX_SCROLL = 2000;
const STEP_PX = 150; // a quarter hour
const AT_START = VIEW_LEFT + 10;
const AT_END = VIEW_LEFT + VIEW_WIDTH - 10;
const BOTH = { start: true, end: true };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup({ scrolled = 0, now = at(15), future = false, lay = layout } = {}) {
	const state = {
		drag: { done: false, future } as { done: boolean; future: boolean } | null,
		scrollLeft: scrolled
	};
	const scrollTo = vi.fn((left: number) => {
		state.scrollLeft = Math.min(left, MAX_SCROLL);
	});
	const retime = vi.fn();
	const onStep = vi.fn();
	const edge = createEdgeExpand({
		drag: () => state.drag,
		layout: () => lay,
		now: () => now,
		stripLeft: () => VIEW_LEFT - state.scrollLeft,
		viewLeft: () => VIEW_LEFT,
		viewWidth: () => VIEW_WIDTH,
		scrollLeft: () => state.scrollLeft,
		scrollTo,
		retime,
		onStep
	});
	const hold = (x: number, sides = BOTH) => {
		edge.watch(x, sides);
		vi.advanceTimersByTime(EXPAND_TICK_MS);
	};
	return { edge, state, scrollTo, retime, onStep, hold };
}

describe('shownEnd', () => {
	it('is the time at the right end of the strip', () => {
		expect(shownEnd(layout)).toBe(at(14));
	});
});

describe('the zones', () => {
	it('are the 24 px inside each edge of the viewport, and all beyond it', () => {
		for (const x of [VIEW_LEFT + 24, VIEW_LEFT - 500]) {
			const { hold, onStep } = setup({ scrolled: 400 });
			hold(x);
			expect(onStep).toHaveBeenCalledTimes(1);
		}
		for (const x of [VIEW_LEFT + VIEW_WIDTH - 24, VIEW_LEFT + VIEW_WIDTH + 500]) {
			const { hold, onStep } = setup({ scrolled: 400 });
			hold(x);
			expect(onStep).toHaveBeenCalledTimes(1);
		}
		const { hold, onStep } = setup({ scrolled: 400 });
		hold(VIEW_LEFT + 25);
		hold(VIEW_LEFT + VIEW_WIDTH - 25);
		expect(onStep).not.toHaveBeenCalled();
	});

	it('only hold on the sides the drag asks for', () => {
		const { hold, onStep, scrollTo } = setup({ scrolled: 400 });
		hold(AT_START, { start: false, end: true });
		hold(AT_END, { start: true, end: false });
		expect(onStep).not.toHaveBeenCalled();
		expect(scrollTo).not.toHaveBeenCalled();
	});
});

describe('held at the start', () => {
	it('scrolls a scrolled strip a step that way first, without showing more', () => {
		const { edge, hold, scrollTo, onStep } = setup({ scrolled: 400 });
		hold(AT_START);
		expect(scrollTo).toHaveBeenLastCalledWith(400 - STEP_PX);
		vi.advanceTimersByTime(EXPAND_TICK_MS);
		expect(scrollTo).toHaveBeenLastCalledWith(400 - 2 * STEP_PX);
		vi.advanceTimersByTime(EXPAND_TICK_MS);
		expect(scrollTo).toHaveBeenLastCalledWith(0);
		expect(edge.range).toEqual({});
		expect(onStep).toHaveBeenCalledTimes(3);
	});

	it('at the left end shows a quarter hour more, not before the midnight of the day', () => {
		const { edge, hold, scrollTo } = setup();
		hold(AT_START);
		expect(edge.range).toEqual({ start: at(8, 45) });
		expect(scrollTo).not.toHaveBeenCalled();

		const early = setup({ lay: { ...layout, origin: at(0, 10) } });
		early.hold(AT_START);
		expect(early.edge.range).toEqual({ start: at(0) });
	});
});

describe('held at the end', () => {
	it('scrolls a strip that is not at its right end a step that way first', () => {
		const { edge, hold, scrollTo } = setup({ scrolled: 1900 });
		hold(AT_END);
		expect(scrollTo).toHaveBeenLastCalledWith(MAX_SCROLL);
		expect(edge.range).toEqual({});
	});

	it('at the right end shows a quarter hour more up to now, then scrolls the new end into view', async () => {
		const { edge, hold, scrollTo, retime, onStep } = setup({ scrolled: MAX_SCROLL });
		hold(AT_END);
		expect(edge.range).toEqual({ end: at(14, 15) });
		expect(onStep).toHaveBeenCalledTimes(1);
		expect(scrollTo).not.toHaveBeenCalled();
		await tick();
		expect(scrollTo).toHaveBeenCalledWith(1e9);
		expect(retime).toHaveBeenCalledTimes(1);

		const near = setup({ scrolled: MAX_SCROLL, now: at(14, 5) });
		near.hold(AT_END);
		expect(near.edge.range).toEqual({ end: at(14, 5) });
	});

	it('stays at now for tracked time (the step still counts), and goes on for a planned part', () => {
		const tracked = setup({ scrolled: MAX_SCROLL, now: at(13) });
		tracked.hold(AT_END);
		expect(tracked.edge.range).toEqual({});
		expect(tracked.onStep).toHaveBeenCalledTimes(1);

		const planned = setup({ scrolled: MAX_SCROLL, now: at(13), future: true });
		planned.hold(AT_END);
		expect(planned.edge.range).toEqual({ end: at(14, 15) });
	});

	it('does not scroll to the new end for a drag that ended meanwhile', async () => {
		const { edge, hold, state, scrollTo, retime } = setup({ scrolled: MAX_SCROLL });
		hold(AT_END);
		expect(edge.range).toEqual({ end: at(14, 15) });
		state.drag = null;
		await tick();
		expect(scrollTo).not.toHaveBeenCalled();
		expect(retime).not.toHaveBeenCalled();
	});
});

describe('the drag', () => {
	it('that is released or gone is not stepped', () => {
		const done = setup();
		done.state.drag!.done = true;
		done.hold(AT_START);
		const none = setup();
		none.state.drag = null;
		none.hold(AT_START);
		for (const s of [done, none]) {
			expect(s.onStep).not.toHaveBeenCalled();
			expect(s.edge.range).toEqual({});
		}
	});

	it('an empty strip is not stepped', () => {
		const { edge, hold, onStep } = setup({ lay: { ...layout, origin: null } });
		hold(AT_START);
		expect(onStep).not.toHaveBeenCalled();
		expect(edge.range).toEqual({});
	});

	it('stop ends the hold and keeps what was added; clear removes it', () => {
		const { edge, hold, onStep } = setup();
		hold(AT_START);
		edge.stop();
		vi.advanceTimersByTime(4 * EXPAND_TICK_MS);
		expect(onStep).toHaveBeenCalledTimes(1);
		expect(edge.range).toEqual({ start: at(8, 45) });
		edge.clear();
		expect(edge.range).toEqual({});
	});
});
