import { MINUTE } from '$lib/timelineRules';

/** Within this many pixels of a viewport edge (or beyond it) a held drag expands the day. */
export const EDGE_ZONE_PX = 24;
/** Every this long in the zone the day expands by one step (the first one after this long too). */
export const EXPAND_TICK_MS = 500;
/** One expansion step: how much more of the day the strip shows. Change it here. */
export const EXPAND_STEP_MS = 15 * MINUTE;
/** How often the hold is checked for a new step (finer than `EXPAND_TICK_MS`, so steps land on time). */
export const EXPAND_POLL_MS = 50;

/** The side of the strip a held drag expands: the day's start or its end. */
export type HoldSide = 'start' | 'end';

/** How many steps the day has expanded after the pointer has been held in a zone for `heldMs`. */
export function expansionSteps(heldMs: number): number {
	return Math.max(0, Math.floor(heldMs / EXPAND_TICK_MS));
}

interface EdgeHoldDeps {
	/** Whether a drag is still live (a released one stops expanding) */
	live: () => boolean;
	/** One more step is due on `side`: the drag expands the strip there */
	onStep: (side: HoldSide) => void;
}

/**
 * Times a pointer held at an edge of the strip's viewport: while it stays in a zone, `onStep` runs every
 * `EXPAND_TICK_MS`. Leaving the zone (or changing sides) starts the count again.
 */
export function createEdgeHold({ live, onStep }: EdgeHoldDeps) {
	let side: HoldSide | null = null;
	let since = 0;
	let steps = 0;
	let timer: ReturnType<typeof setInterval> | undefined;

	function tick() {
		if (!live() || side === null) return;
		const n = expansionSteps(Date.now() - since);
		for (; steps < n; steps++) onStep(side);
	}

	return {
		/** Called on each pointer move of a drag: the zone the pointer is in, if any. */
		watch(at: HoldSide | null) {
			if (at !== side) {
				side = at;
				since = Date.now();
				steps = 0;
			}
			if (at !== null) timer ??= setInterval(tick, EXPAND_POLL_MS);
		},
		/** Ends the hold. */
		stop() {
			clearInterval(timer);
			timer = undefined;
			side = null;
			steps = 0;
		}
	};
}
