import { tick } from 'svelte';
import {
	shownEnd,
	type TimelineBlock,
	type TimelineLayout,
	type TimelineRange
} from '$lib/timeline';
import { dayEndOf, dayStartOf, MINUTE } from '$lib/timelineRules';
import { createEdgeHold, EDGE_ZONE_PX, EXPAND_STEP_MS, type HoldSide } from './timelineEdgeHold';

/** A scroll offset past any strip's width: the browser clamps it to the right end. */
const SCROLL_END = 1e9;

/** What the drag, the placing and the edge hold read from the strip, all lazily (getters), so they stay reactive and own no view state. */
export interface StripView {
	/** The blocks the rules work on (all of the day) */
	blocks: () => TimelineBlock[];
	/** The live layout: the pointer is turned into a time on it, and the previews are drawn on it */
	layout: () => TimelineLayout;
	now: () => number;
	/** Focus mode: no stealing from a neighbour, no card placed */
	focus: () => boolean;
	strip: () => HTMLElement | undefined;
	/** The strip's left edge on screen (it moves with the scroll offset) */
	stripLeft: () => number;
	/** The viewport's left edge on screen (falls back to the strip's) */
	viewLeft?: () => number | undefined;
	/** The viewport's width; without it there is no zone at the right edge */
	viewWidth?: () => number | undefined;
	scrollLeft: () => number;
	/** Scrolls the strip: only a drag held at an edge of the viewport does */
	scrollTo?: (left: number) => void;
}

interface EdgeExpandDeps extends Pick<
	StripView,
	'layout' | 'now' | 'stripLeft' | 'viewLeft' | 'viewWidth' | 'scrollLeft' | 'scrollTo'
> {
	/**
	 * The drag going on, if any: a released one (`done`) expands no more; `future`: what it drags may lie
	 * after now, so the strip can expand past now.
	 */
	drag: () => { done: boolean; future: boolean } | null;
	/** Reads the dragged time again from the pointer (the strip's new end was scrolled into view) */
	retime: () => void;
	/** A step was taken for the live drag: the strip scrolled or grew under its pointer (or is at its limit) */
	onStep: () => void;
}

/**
 * What a drag held at an edge of the viewport does to the strip: it scrolls a zoomed strip that way, then
 * shows more of the day (`range`), a step per tick of the hold (`createEdgeHold`).
 */
export function createEdgeExpand(deps: EdgeExpandDeps) {
	const {
		drag,
		layout,
		now,
		stripLeft,
		viewLeft,
		viewWidth,
		scrollLeft,
		scrollTo,
		retime,
		onStep
	} = deps;
	// What a drag held at an edge has added to the strip (`layoutTimeline`'s `range`); gone with the drag.
	let range: TimelineRange = $state({});

	const hold = createEdgeHold({
		live: () => {
			const d = drag();
			return !!d && !d.done;
		},
		onStep: expand
	});

	/** Called on each pointer move of a drag at viewport x `x`: starts or ends the hold at the viewport's edges `sides`. */
	function watch(x: number, sides: { start: boolean; end: boolean }) {
		const left = viewLeft?.() ?? stripLeft() + scrollLeft();
		const width = viewWidth?.();
		const side: HoldSide | null =
			sides.start && x <= left + EDGE_ZONE_PX
				? 'start'
				: sides.end && width !== undefined && x >= left + width - EDGE_ZONE_PX
					? 'end'
					: null;
		hold.watch(side);
	}

	/**
	 * One more step of a drag held at an edge of the viewport: a zoomed strip first scrolls that way; at its
	 * end the strip shows `EXPAND_STEP_MS` more of the day (not before its midnight, not past its end, and
	 * past now only for a planned part). The dragged time follows the pointer on the new strip (`onStep`).
	 */
	function expand(side: HoldSide) {
		const d = drag();
		const lay = layout();
		if (!d || d.done || lay.origin === null) return;
		const at = scrollLeft();
		const max = Math.max(lay.contentWidth - (viewWidth?.() ?? lay.contentWidth), 0);
		const stepPx = (EXPAND_STEP_MS / MINUTE) * lay.pxPerMin;
		if (side === 'start') {
			if (at > 0.5) scrollTo?.(Math.max(at - stepPx, 0));
			else {
				range = {
					...range,
					start: Math.max(lay.origin - EXPAND_STEP_MS, dayStartOf(lay.origin))
				};
			}
		} else if (at < max - 0.5) {
			scrollTo?.(Math.min(at + stepPx, max));
		} else {
			const end = shownEnd(lay);
			const limit = Math.min(dayEndOf(lay.origin), d.future ? Infinity : now());
			if (limit > end) {
				range = { ...range, end: Math.min(end + EXPAND_STEP_MS, limit) };
				// Once the wider strip is drawn, its new end is scrolled into view.
				void tick().then(() => {
					if (drag() !== d || d.done) return;
					scrollTo?.(SCROLL_END);
					retime();
				});
			}
		}
		onStep();
	}

	return {
		/** What the held drag has added to the strip (`layoutTimeline`'s `range`) */
		get range() {
			return range;
		},
		watch,
		/** Ends the hold; what it added stays until `clear`. */
		stop: hold.stop,
		/** The drag is over: what it added to the strip goes. */
		clear() {
			range = {};
		}
	};
}
