import { tick } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TimelineLayout } from '$lib/timeline';
import { createTimelineZoom, ZOOM_STEP } from './timelineZoom.svelte';

const FIT = 2; // px per minute at fit
const MAX_ZOOM = 4;
const WIDTH = 600;
const VIEW_LEFT = 50;

function setup({ focus = false, readonly = false, empty = false } = {}) {
	const state = { busy: false };
	const scroll = { pinned: true };
	const el = {
		scrollLeft: 0,
		clientWidth: WIDTH,
		getBoundingClientRect: () => ({ left: VIEW_LEFT })
	};
	const zoom = createTimelineZoom({
		readonly: () => readonly,
		focus: () => focus,
		// As `layoutTimeline`: the scale follows the zoom asked for.
		layout: () =>
			({
				origin: empty ? null : 0,
				zoom: zoom.value,
				maxZoom: MAX_ZOOM,
				fitPxPerMin: FIT,
				pxPerMin: FIT * zoom.value
			}) as TimelineLayout,
		scroller: () => el as unknown as HTMLElement,
		width: () => WIDTH,
		busy: () => state.busy,
		scroll
	});
	return { zoom, scroll, el, state };
}

const wheel = (init: Partial<WheelEvent>) => {
	const e = { deltaX: 0, deltaY: 0, deltaMode: 0, clientX: 0, preventDefault: vi.fn(), ...init };
	return e as typeof e & WheelEvent;
};

// The Today strip's zoom is shared by the module: every test starts at fit.
beforeEach(() => setup().zoom.fit());

describe('zoomBy', () => {
	it('keeps the time under the anchor where it is, and lets go of the right end', async () => {
		const { zoom, scroll, el } = setup();
		el.scrollLeft = 20;
		// 60 minutes are under viewport x 100.
		await zoom.zoomBy(2, 100);
		expect(zoom.value).toBe(2);
		expect(el.scrollLeft).toBe(60 * FIT * 2 - 100);
		expect(scroll.pinned).toBe(false);
		await zoom.zoomBy(0.75, 300);
		expect(zoom.value).toBe(1.5);
		// (140 + 300) / 4 = 110 minutes under x 300.
		expect(el.scrollLeft).toBe(110 * FIT * 1.5 - 300);
	});

	it('stays between fit and the most the layout allows', async () => {
		const { zoom, scroll, el } = setup();
		await zoom.zoomBy(0.5, 100);
		expect(zoom.value).toBe(1);
		// Nothing changed: the strip stays at its right end and is not scrolled.
		expect(scroll.pinned).toBe(true);
		await zoom.zoomBy(100, 100);
		expect(zoom.value).toBe(MAX_ZOOM);
		const at = el.scrollLeft;
		scroll.pinned = true;
		await zoom.zoomBy(2, 0);
		expect(zoom.value).toBe(MAX_ZOOM);
		expect(el.scrollLeft).toBe(at);
		expect(scroll.pinned).toBe(true);
	});

	it('does nothing during a drag or on an empty strip', async () => {
		const { zoom, state } = setup();
		state.busy = true;
		await zoom.zoomBy(2, 100);
		expect(zoom.value).toBe(1);
		const empty = setup({ empty: true });
		await empty.zoom.zoomBy(2, 100);
		expect(empty.zoom.value).toBe(1);
	});
});

describe('the buttons', () => {
	it('zoom a step around the middle of the viewport', async () => {
		const { zoom, scroll, el } = setup();
		scroll.pinned = false;
		await zoom.zoomIn();
		expect(zoom.value).toBe(ZOOM_STEP);
		// 150 minutes were under the middle (x 300).
		expect(el.scrollLeft).toBe(150 * FIT * ZOOM_STEP - WIDTH / 2);
		expect(scroll.pinned).toBe(false);
		await zoom.zoomOut();
		expect(zoom.value).toBe(1);
		expect(el.scrollLeft).toBe(0);
	});

	it('leave a strip at its right end there: it is not scrolled, and stays pinned', async () => {
		const { zoom, scroll, el } = setup();
		el.scrollLeft = 7;
		await zoom.zoomIn();
		expect(zoom.value).toBe(ZOOM_STEP);
		expect(scroll.pinned).toBe(true);
		expect(el.scrollLeft).toBe(7);
	});

	it('fit goes back to the whole day, at the left, pinned to the end', async () => {
		const { zoom, scroll, el } = setup();
		await zoom.zoomBy(3, 100);
		expect(scroll.pinned).toBe(false);
		zoom.fit();
		expect(zoom.value).toBe(1);
		expect(el.scrollLeft).toBe(0);
		expect(scroll.pinned).toBe(true);
	});
});

describe('whose zoom', () => {
	it('the Today strips share one, a focus-mode strip keeps its own, the phone has none', async () => {
		const today = setup();
		const other = setup();
		const focused = setup({ focus: true });
		const phone = setup({ readonly: true });
		await today.zoom.zoomBy(2, 0);
		expect(other.zoom.value).toBe(2);
		expect(focused.zoom.value).toBe(1);
		expect(phone.zoom.value).toBe(1);
		await focused.zoom.zoomBy(3, 0);
		expect(focused.zoom.value).toBe(3);
		expect(setup({ focus: true }).zoom.value).toBe(1);
		expect(today.zoom.value).toBe(2);
		focused.zoom.fit();
		expect(focused.zoom.value).toBe(1);
		expect(today.zoom.value).toBe(2);
	});
});

describe('the wheel', () => {
	it('up / down zooms around the pointer, Ctrl or not, and never scrolls the page', async () => {
		const { zoom, el } = setup();
		const e = wheel({ deltaY: -100, clientX: VIEW_LEFT + 100 });
		zoom.wheel(e, el as unknown as HTMLElement);
		await tick();
		expect(e.preventDefault).toHaveBeenCalled();
		const z = Math.exp(100 * 0.0025);
		expect(zoom.value).toBeCloseTo(z);
		// 50 minutes were under the pointer (x 100 in the viewport).
		expect(el.scrollLeft).toBeCloseTo(50 * FIT * z - 100);
		// Ctrl + wheel zooms even when the wheel is mostly sideways.
		zoom.wheel(wheel({ deltaX: 500, deltaY: 100, ctrlKey: true }), el as unknown as HTMLElement);
		await tick();
		expect(zoom.value).toBeCloseTo(1);
	});

	it('sideways, or with Shift, scrolls the strip instead', () => {
		const { zoom, el } = setup();
		const e = wheel({ deltaX: 30, deltaY: 10 });
		zoom.wheel(e, el as unknown as HTMLElement);
		expect(e.preventDefault).toHaveBeenCalled();
		expect(el.scrollLeft).toBe(30);
		zoom.wheel(wheel({ deltaY: 40, shiftKey: true }), el as unknown as HTMLElement);
		expect(el.scrollLeft).toBe(70);
		expect(zoom.value).toBe(1);
	});

	it('counts lines as 16 px and pages as the viewport', () => {
		const { zoom, el } = setup();
		zoom.wheel(wheel({ deltaX: 2, deltaMode: 1 }), el as unknown as HTMLElement);
		expect(el.scrollLeft).toBe(32);
		zoom.wheel(wheel({ deltaX: 1, deltaMode: 2 }), el as unknown as HTMLElement);
		expect(el.scrollLeft).toBe(32 + WIDTH);
	});
});
