import type { TimelineLayout } from '$lib/timeline';
import { MINUTE } from '$lib/timelineRules';

interface TimelineScrollDeps {
	/** The viewport (the scrolling box) */
	scroller: () => HTMLElement | undefined;
	layout: () => TimelineLayout;
	/** A drag is going on: held at an edge it scrolls the strip itself, so nothing is kept meanwhile */
	busy: () => boolean;
	/** The strip moved under a held pointer: the dragged time is read again */
	retime: () => void;
}

/**
 * How the strip scrolls inside its viewport: it stays at its right end ("now") until scrolled away from
 * it, and keeps the time under its left edge when the strip's start moves. `keepEnd` and `keepOrigin` are
 * run by the component as effects (they read `layout()`), `onScroll` is its scroll handler.
 */
export function createTimelineScroll({ scroller, layout, busy, retime }: TimelineScrollDeps) {
	// Not scrolled away from the right end: "now" stays in view as time passes.
	let pinned = true;
	let seen: { origin: number | null; pxPerMin: number } | null = null;

	return {
		/** At the right end: zooming with the buttons keeps it there, a zoom around the pointer or a scroll releases it. */
		get pinned() {
			return pinned;
		},
		set pinned(to: boolean) {
			pinned = to;
		},

		onScroll() {
			const el = scroller();
			if (el) pinned = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
			// The strip moved under a held pointer: the dragged time follows.
			retime();
		},

		/** Keep "now" in view while pinned to the right end (an effect: runs when the layout changes). */
		keepEnd() {
			void layout();
			if (busy() || !pinned) return;
			const el = scroller();
			if (el) el.scrollLeft = el.scrollWidth;
		},

		/**
		 * The origin moves when the first block starts earlier, and the scale can change with it. Keep the
		 * same time under the left edge: convert the offset at the old scale and origin to the new one. Not during
		 * a drag: held at an edge it expands the strip under the pointer and scrolls it itself. (An effect.)
		 */
		keepOrigin() {
			const { origin, pxPerMin } = layout();
			const prev = seen;
			seen = { origin, pxPerMin };
			if (busy() || !prev || pinned) return;
			const el = scroller();
			if (!el || origin === null || prev.origin === null || origin === prev.origin) return;
			const minutes = el.scrollLeft / prev.pxPerMin + (prev.origin - origin) / MINUTE;
			el.scrollLeft = minutes * pxPerMin;
		}
	};
}
