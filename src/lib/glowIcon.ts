// The app icon's glow following the cursor (GlowIcon.svelte, in the What's new header).
// The icon's layers (Project Overview/design-wip/icon-layers): panel (#2e3440) · glow · rim · stopwatch.
// At rest the glow is the original top-to-bottom gradient (#434c5e opaque at the top, fading out), so
// panel + rest glow + rim + stopwatch is the static icon. Near the cursor the rest glow cross-fades into a
// radial highlight centred on the cursor (kept inside the tile). Cursor near the top = rest = static icon.

/** Icon units: the SVG's 1024 x 1024 viewBox. */
export const TILE = 1024;
/** The rest glow's brightest point: the middle of the top edge. */
const REST = { x: 512, y: 0 };
/** How far from the edge of a 256 px icon (in screen px) the cursor starts to pull the glow. */
const REACH_PX = 120;
/** Keep the highlight's centre this far inside the tile (icon units). */
const INSET = 90;

export type Glow = {
	/** Opacity of the rest (linear) glow, 0-1. */
	rest: number;
	/** Opacity of the radial highlight, 0-1. */
	spot: number;
	/** Highlight centre, icon units. */
	x: number;
	y: number;
	/** Highlight colour mix toward the brighter #4c566a: 0.6 of the highlight strength nearby, 1 with the cursor on the icon. */
	heat: number;
};

export const RESTING: Glow = { rest: 1, spot: 0, x: REST.x, y: REST.y, heat: 0 };

type Box = { left: number; top: number; width: number; height: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Where the glow wants to be for a cursor (client px; null: gone) and the icon's box. */
export function target(cursor: { x: number; y: number } | null, box: Box): Glow {
	if (!cursor) return RESTING;
	const dx = Math.max(box.left - cursor.x, 0, cursor.x - (box.left + box.width));
	const dy = Math.max(box.top - cursor.y, 0, cursor.y - (box.top + box.height));
	const edge = Math.hypot(dx, dy);
	// The reach scales with the icon so a 52 px icon and a 256 px one feel alike (60 px minimum).
	const reach = Math.max(60, REACH_PX * (box.width / 256));
	const near = smooth(clamp(1 - edge / reach, 0, 1));
	if (near === 0) return RESTING;
	const k = TILE / box.width;
	const x = clamp((cursor.x - box.left) * k, INSET, TILE - INSET);
	const y = clamp((cursor.y - box.top) * k, INSET, TILE - INSET);
	// How far the highlight is from the rest point: 0 at the top middle, 1 from about half the tile away.
	const away = smooth(clamp((Math.hypot(x - REST.x, y - INSET) - 40) / 460, 0, 1));
	const spot = near * away;
	return { rest: 1 - spot, spot, x, y, heat: spot * (0.6 + 0.4 * clamp(1 - edge / 8, 0, 1)) };
}

/** One easing step toward the target (frame-rate independent, ~120 ms time constant). */
export function step(cur: Glow, to: Glow, dtMs: number): Glow {
	const a = 1 - Math.exp(-dtMs / 120);
	const mix = (p: number, q: number) => p + (q - p) * a;
	return {
		rest: mix(cur.rest, to.rest),
		spot: mix(cur.spot, to.spot),
		x: mix(cur.x, to.x),
		y: mix(cur.y, to.y),
		heat: mix(cur.heat, to.heat)
	};
}

/** Close enough to the target to stop animating. */
export const settled = (cur: Glow, to: Glow) =>
	Math.abs(cur.rest - to.rest) < 0.002 &&
	Math.abs(cur.x - to.x) < 0.5 &&
	Math.abs(cur.y - to.y) < 0.5;

/** #434c5e mixed toward #4c566a by heat. */
export function spotColor(heat: number): string {
	const from = [0x43, 0x4c, 0x5e];
	const to = [0x4c, 0x56, 0x6a];
	const hex = (v: number, i: number) =>
		Math.round(v + (to[i] - v) * heat)
			.toString(16)
			.padStart(2, '0');
	return '#' + from.map(hex).join('');
}
