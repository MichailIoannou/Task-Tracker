import { tick } from 'svelte';
import type { TimelineLayout } from '$lib/timeline';

/** How much one "+" / "−" press zooms */
export const ZOOM_STEP = 1.5;

// The Today strip's zoom (1 = fit) is view state: it outlives the tab but is not saved. Focus-mode
// strips keep their own, per instance.
let todayZoom = $state(1);

interface TimelineZoomDeps {
	/** The phone: always the fit scale */
	readonly: () => boolean;
	/** Focus mode: the strip keeps its own zoom */
	focus: () => boolean;
	/** The live layout (it is laid out with `value`, so it follows a zoom after a `tick`) */
	layout: () => TimelineLayout;
	/** The viewport (the scrolling box) */
	scroller: () => HTMLElement | undefined;
	/** The viewport's width: the buttons zoom around its middle */
	width: () => number;
	/** A drag is going on: no zooming meanwhile */
	busy: () => boolean;
	/** The strip's scroll keeping (`createTimelineScroll`): whether it stays at its right end */
	scroll: { pinned: boolean };
}

/** The strip's zoom: its value, the `−` / `+` / fit buttons and the wheel. */
export function createTimelineZoom(deps: TimelineZoomDeps) {
	const { readonly, focus, layout, scroller, width, busy, scroll } = deps;
	let ownZoom = $state(1);

	function setZoom(z: number) {
		if (focus()) ownZoom = z;
		else todayZoom = z;
	}

	/** Zooms by `factor`, keeping the time at viewport x `anchorX` where it is (or, with `keepEnd`, the right end when it was in view). */
	async function zoomBy(factor: number, anchorX: number, keepEnd = false) {
		const el = scroller();
		const lay = layout();
		if (busy() || !el || lay.origin === null) return;
		const next = Math.min(Math.max(lay.zoom * factor, 1), lay.maxZoom);
		if (next === lay.zoom) return;
		const minutes = (el.scrollLeft + anchorX) / lay.pxPerMin;
		// The buttons keep "now" in view when the strip was at its right end.
		const toEnd = keepEnd && scroll.pinned;
		scroll.pinned = toEnd;
		setZoom(next);
		await tick();
		if (toEnd) return;
		// The strip is laid out again by now: the new scale is read from it.
		const after = scroller();
		if (after) after.scrollLeft = minutes * layout().fitPxPerMin * next - anchorX;
	}

	return {
		/** The zoom asked for (1 = fit); the layout clamps it (`layout.zoom`) */
		get value() {
			return readonly() ? 1 : focus() ? ownZoom : todayZoom;
		},
		zoomBy,
		/** The `+` button: around the viewport's middle, staying at the right end */
		zoomIn: () => zoomBy(ZOOM_STEP, width() / 2, true),
		/** The `−` button */
		zoomOut: () => zoomBy(1 / ZOOM_STEP, width() / 2, true),
		/** Back to the fit scale */
		fit() {
			scroll.pinned = true;
			setZoom(1);
			const el = scroller();
			if (el) el.scrollLeft = 0;
		},
		/**
		 * The wheel over the viewport `el`: up / down zooms around the pointer (Ctrl or not); a horizontal wheel, a
		 * swipe, or Shift + wheel scrolls the zoomed strip sideways. The page never scrolls under it.
		 */
		wheel(e: WheelEvent, el: HTMLElement) {
			e.preventDefault();
			// Wheel deltas come in lines or pages in some browsers; turn them into pixels.
			const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth : 1;
			const dx = e.deltaX * unit;
			const dy = e.deltaY * unit;
			const horizontal = !e.ctrlKey && (e.shiftKey || Math.abs(dx) > Math.abs(dy));
			if (horizontal) {
				el.scrollLeft += Math.abs(dx) > Math.abs(dy) ? dx : dy;
			} else {
				void zoomBy(Math.exp(-dy * 0.0025), e.clientX - el.getBoundingClientRect().left);
			}
		}
	};
}
