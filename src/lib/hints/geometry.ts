// Where a hint's cut-out and callout go, and the shapes drawn for them. Pure (boxes in, numbers and SVG
// paths out), so it is unit tested; HintOverlay.svelte measures the page and draws.
import type { Placement } from './sequences';

export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}
export interface Size {
	width: number;
	height: number;
}
export type Side = Exclude<Placement, 'auto'>;

/** Cut-out edge to the tail's tip. */
export const GAP = 8;
/** The tail's length. */
export const TAIL = 9;
/** Half the tail's base. */
const TAIL_HALF = 8;
/** Callout corner radius. */
const CORNER = 10;
/** Callout to the window's edges. */
export const MARGIN = 12;

/** The target's box grown by `pad`, kept 2 px inside the window so the ring shows whole. */
export function cutout(target: Box, pad: number, view: Size): Box {
	const x = Math.max(2, target.x - pad);
	const y = Math.max(2, target.y - pad);
	const right = Math.min(view.width - 2, target.x + target.width + pad);
	const bottom = Math.min(view.height - 2, target.y + target.height + pad);
	return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

/** The cut-out's corner radius: `round` is half its smaller side; never more than that. */
export function cutoutRadius(hole: Box, radius: number | 'round' = 10): number {
	const half = Math.min(hole.width, hole.height) / 2;
	return radius === 'round' ? half : Math.min(radius, half);
}

/** `v` within lo..hi; `lo` wins when the range is empty (a callout wider than the window keeps its left edge). */
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * The callout's side and top-left corner: below the cut-out when there is room, else above, else right,
 * else left (or `placement` when given); centred on the target and kept `MARGIN` inside the window.
 */
export function placeCallout(
	hole: Box,
	card: Size,
	view: Size,
	placement: Placement = 'auto'
): { side: Side; x: number; y: number } {
	const reach = GAP + TAIL + MARGIN;
	const room: Record<Side, boolean> = {
		bottom: view.height - (hole.y + hole.height) - reach >= card.height,
		top: hole.y - reach >= card.height,
		right: view.width - (hole.x + hole.width) - reach >= card.width,
		left: hole.x - reach >= card.width
	};
	const side: Side =
		placement !== 'auto'
			? placement
			: ((['bottom', 'top', 'right', 'left'] as const).find((s) => room[s]) ??
				// Nowhere fits (a small window, such as the popup's): the roomier of below and above.
				(hole.y > view.height - (hole.y + hole.height) ? 'top' : 'bottom'));
	const out = GAP + TAIL;
	if (side === 'bottom' || side === 'top') {
		const x = clamp(
			hole.x + hole.width / 2 - card.width / 2,
			MARGIN,
			view.width - card.width - MARGIN
		);
		// Kept on screen even when it does not quite fit (it may then cover the cut-out's edge).
		const y =
			side === 'bottom'
				? Math.min(hole.y + hole.height + out, view.height - card.height)
				: Math.max(hole.y - out - card.height, 0);
		return { side, x, y };
	}
	const y = clamp(
		hole.y + hole.height / 2 - card.height / 2,
		MARGIN,
		view.height - card.height - MARGIN
	);
	const x = side === 'right' ? hole.x + hole.width + out : hole.x - out - card.width;
	return { side, x, y };
}

/** The window minus the rounded cut-out, as one even-odd path (no cut-out: the whole window). */
export function scrimPath(view: Size, hole: Box | null, radius = 10): string {
	let d = `M0 0H${view.width}V${view.height}H0Z`;
	if (!hole) return d;
	const { x, y, width: w, height: h } = hole;
	const r = Math.min(radius, w / 2, h / 2);
	d += ` M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
	return d;
}

/**
 * The speech bubble: the callout's rounded box and its tail as ONE path, so one fill and one stroke draw
 * both and there is no seam where they meet. In the callout's own coordinates (0,0 its top-left); the
 * tail sits on the side facing the target (`side` is where the callout is, so the tail is on the opposite
 * edge), its tip at `along` (x for top/bottom tails, y for left/right), kept clear of the corners.
 * Lines sit on half pixels so the 1 px stroke stays crisp.
 */
export function bubblePath(card: Size, side: Side | null, along: number): string {
	const R = CORNER;
	const hs = 0.5;
	const L = hs;
	const T = hs;
	const Rt = card.width - hs;
	const B = card.height - hs;
	const tail =
		side && ({ bottom: 'top', top: 'bottom', right: 'left', left: 'right' } as const)[side];
	const span = tail === 'top' || tail === 'bottom' ? card.width : card.height;
	const at = clamp(along, R + TAIL_HALF + 4, span - R - TAIL_HALF - 4);
	let d = `M${L + R} ${T}`;
	if (tail === 'top') d += `H${at - TAIL_HALF}L${at} ${T - TAIL}L${at + TAIL_HALF} ${T}`;
	d += `H${Rt - R}A${R} ${R} 0 0 1 ${Rt} ${T + R}`;
	if (tail === 'right') d += `V${at - TAIL_HALF}L${Rt + TAIL} ${at}L${Rt} ${at + TAIL_HALF}`;
	d += `V${B - R}A${R} ${R} 0 0 1 ${Rt - R} ${B}`;
	if (tail === 'bottom') d += `H${at + TAIL_HALF}L${at} ${B + TAIL}L${at - TAIL_HALF} ${B}`;
	d += `H${L + R}A${R} ${R} 0 0 1 ${L} ${B - R}`;
	if (tail === 'left') d += `V${at + TAIL_HALF}L${L - TAIL} ${at}L${L} ${at - TAIL_HALF}`;
	d += `V${T + R}A${R} ${R} 0 0 1 ${L + R} ${T}Z`;
	return d;
}

/** Where along the callout's edge the tail points: at the cut-out's centre, in the callout's coordinates. */
export function tailAlong(hole: Box, side: Side, callout: { x: number; y: number }): number {
	return side === 'top' || side === 'bottom'
		? hole.x + hole.width / 2 - callout.x
		: hole.y + hole.height / 2 - callout.y;
}
