import { describe, expect, it, vi } from 'vitest';
import type { TimelineLayout } from '$lib/timeline';
import { createTimelineScroll } from './timelineScroll';

const at = (h: number, m = 0) => new Date(2026, 9, 9, h, m).getTime();

function setup({ mounted = true } = {}) {
	const state = {
		busy: false,
		layout: { origin: at(9), pxPerMin: 4 } as TimelineLayout
	};
	const el = { scrollLeft: 0, clientWidth: 600, scrollWidth: 2400 };
	const retime = vi.fn();
	const scroll = createTimelineScroll({
		scroller: () => (mounted ? (el as HTMLElement) : undefined),
		layout: () => state.layout,
		busy: () => state.busy,
		retime
	});
	const scrollTo = (left: number) => {
		el.scrollLeft = left;
		scroll.onScroll();
	};
	return { scroll, state, el, retime, scrollTo };
}

describe('onScroll', () => {
	it('is pinned at the right end (within 2 px), and released when scrolled away from it', () => {
		const { scroll, scrollTo } = setup();
		expect(scroll.pinned).toBe(true);
		scrollTo(1000);
		expect(scroll.pinned).toBe(false);
		scrollTo(1798);
		expect(scroll.pinned).toBe(true);
		scrollTo(1797);
		expect(scroll.pinned).toBe(false);
		scrollTo(1800);
		expect(scroll.pinned).toBe(true);
	});

	it('reads the dragged time again, with or without a viewport', () => {
		const { scrollTo, retime } = setup();
		scrollTo(10);
		expect(retime).toHaveBeenCalledTimes(1);
		const none = setup({ mounted: false });
		none.scroll.onScroll();
		expect(none.retime).toHaveBeenCalledTimes(1);
		expect(none.scroll.pinned).toBe(true);
	});
});

describe('keepEnd', () => {
	it('scrolls to the right end while pinned', () => {
		const { scroll, el } = setup();
		scroll.keepEnd();
		expect(el.scrollLeft).toBe(2400);
	});

	it('leaves the strip alone once scrolled away, and during a drag', () => {
		const { scroll, state, el, scrollTo } = setup();
		scrollTo(300);
		scroll.keepEnd();
		expect(el.scrollLeft).toBe(300);
		scroll.pinned = true;
		state.busy = true;
		scroll.keepEnd();
		expect(el.scrollLeft).toBe(300);
		state.busy = false;
		scroll.keepEnd();
		expect(el.scrollLeft).toBe(2400);
	});
});

describe('keepOrigin', () => {
	it('keeps the time under the left edge when the origin and the scale change', () => {
		const { scroll, state, el, scrollTo } = setup();
		scroll.keepOrigin();
		scrollTo(400); // 100 minutes after 09:00: 10:40
		expect(el.scrollLeft).toBe(400);
		// The first block now starts an hour earlier, and the day fits at a smaller scale.
		state.layout = { origin: at(8), pxPerMin: 3 } as TimelineLayout;
		scroll.keepOrigin();
		expect(el.scrollLeft).toBe(160 * 3);
		// The same origin again: nothing to convert.
		state.layout = { origin: at(8), pxPerMin: 5 } as TimelineLayout;
		scroll.keepOrigin();
		expect(el.scrollLeft).toBe(480);
	});

	it('does nothing the first time, while pinned, or with an empty strip before or after', () => {
		const first = setup();
		first.scrollTo(400);
		first.scroll.keepOrigin();
		expect(first.el.scrollLeft).toBe(400);

		const pinned = setup();
		pinned.scroll.keepOrigin();
		pinned.state.layout = { origin: at(8), pxPerMin: 4 } as TimelineLayout;
		pinned.scroll.keepOrigin();
		expect(pinned.el.scrollLeft).toBe(0);

		const empty = setup();
		empty.scrollTo(400);
		empty.state.layout = { origin: null, pxPerMin: 4 } as TimelineLayout;
		empty.scroll.keepOrigin();
		empty.state.layout = { origin: at(8), pxPerMin: 4 } as TimelineLayout;
		empty.scroll.keepOrigin();
		expect(empty.el.scrollLeft).toBe(400);
		empty.state.layout = { origin: null, pxPerMin: 4 } as TimelineLayout;
		empty.scroll.keepOrigin();
		expect(empty.el.scrollLeft).toBe(400);
	});

	it('skips a change during a drag, but measures the next one from it', () => {
		const { scroll, state, el, scrollTo } = setup();
		scroll.keepOrigin();
		scrollTo(400);
		state.busy = true;
		state.layout = { origin: at(8, 30), pxPerMin: 4 } as TimelineLayout;
		scroll.keepOrigin();
		expect(el.scrollLeft).toBe(400);
		state.busy = false;
		state.layout = { origin: at(8), pxPerMin: 4 } as TimelineLayout;
		scroll.keepOrigin();
		// Half an hour more than the strip seen during the drag.
		expect(el.scrollLeft).toBe(400 + 30 * 4);
	});
});
