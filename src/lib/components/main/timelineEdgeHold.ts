import { MINUTE } from '$lib/timelineRules';

/** Within this many pixels of the viewport's left edge (or beyond it) a held drag expands the day. */
export const EDGE_ZONE_PX = 24;
/** How long the pointer must rest in the zone before the day starts to expand. */
export const EXPAND_DELAY_MS = 500;
/** Every this long in the zone, after the delay, the day expands by one step. */
export const EXPAND_TICK_MS = 250;
/** One expansion step: 0.15 minute (9 s), literal from the spec. Change it here. */
export const EXPAND_STEP_MS = 0.15 * MINUTE;
/** How often the hold is checked for a new step (finer than `EXPAND_TICK_MS`, so steps land on time). */
export const EXPAND_POLL_MS = 50;

/** How many steps the day has expanded after the pointer has been held in the zone for `heldMs`. */
export function expansionSteps(heldMs: number): number {
	return heldMs < EXPAND_DELAY_MS ? 0 : 1 + Math.floor((heldMs - EXPAND_DELAY_MS) / EXPAND_TICK_MS);
}

interface EdgeHoldDeps {
	/** Whether a drag is still live (a released one stops expanding) */
	live: () => boolean;
	/** The bias grew: the drag re-derives its dragged time */
	onChange: () => void;
}

/**
 * Holding the pointer at the left edge expands the day: `bias` ms are taken off the dragged time. It stays
 * until the drag ends (`stop`).
 */
export function createEdgeHold({ live, onChange }: EdgeHoldDeps) {
	let bias = 0;
	let holdSince: number | null = null;
	let timer: ReturnType<typeof setInterval> | undefined;
	let steps = 0;

	function tick() {
		if (!live() || holdSince === null) return;
		const n = expansionSteps(Date.now() - holdSince);
		if (n === steps) return;
		bias += (n - steps) * EXPAND_STEP_MS;
		steps = n;
		onChange();
	}

	return {
		/** The dragged time with the expansion taken off */
		adjust: (raw: number) => raw - bias,
		/** Called on each pointer move of a drag that can change the day's start. */
		watch(inZone: boolean) {
			if (!inZone) {
				holdSince = null;
				steps = 0;
				return;
			}
			if (holdSince === null) {
				holdSince = Date.now();
				steps = 0;
			}
			timer ??= setInterval(tick, EXPAND_POLL_MS);
		},
		/** Ends the hold and forgets the expansion. */
		stop() {
			clearInterval(timer);
			timer = undefined;
			holdSince = null;
			bias = 0;
			steps = 0;
		}
	};
}
