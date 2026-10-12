/** Picker-wheel effect: when a list overflows its scroll container, cards near the top and bottom edge shrink and fade. */

import { prefersReducedMotion } from '$lib/motion';

function scroller(node: HTMLElement): HTMLElement | null {
	for (let el = node.parentElement; el; el = el.parentElement) {
		const y = getComputedStyle(el).overflowY;
		if (y === 'auto' || y === 'scroll') return el;
	}
	return null;
}

/** The edge zone, as a share of the scroll box's height, in which cards shrink and fade. */
const ZONE = 0.2;
/** How much a card at the very edge shrinks and fades (share of its size / opacity). */
const MAX_SHRINK = 0.12;
const MAX_FADE = 0.5;

/**
 * How much a card whose vertical middle is at `mid` (box `top`..`bottom`) is shrunk and faded, 0..1: full within the
 * edge `zone` of the box, none beyond it. An edge counts only when `canUp` / `canDown` (more to scroll that way).
 */
export function edgeFade(
	mid: number,
	top: number,
	bottom: number,
	zone: number,
	canUp: boolean,
	canDown: boolean
): number {
	let d = Infinity;
	if (canUp) d = Math.min(d, mid - top);
	if (canDown) d = Math.min(d, bottom - mid);
	if (d === Infinity || zone <= 0) return 0;
	return Math.min(1, Math.max(0, (zone - d) / zone));
}

/** Uses the CSS `scale` and `filter` properties, so it leaves `transform`, `opacity` and outlines alone; a card in the middle gets no style at all. */
export function wheel(node: HTMLElement, enabled: boolean) {
	let on = enabled;
	let box: HTMLElement | null = null;
	let frame = 0;

	function clear() {
		for (const c of node.children) {
			(c as HTMLElement).style.removeProperty('scale');
			(c as HTMLElement).style.removeProperty('filter');
		}
	}

	function apply() {
		frame = 0;
		if (!box || !on || prefersReducedMotion() || box.scrollHeight <= box.clientHeight + 1)
			return clear();
		const r = box.getBoundingClientRect();
		const zone = r.height * ZONE;
		const canUp = box.scrollTop > 1;
		const canDown = box.scrollTop + box.clientHeight < box.scrollHeight - 1;
		for (const c of node.children) {
			const el = c as HTMLElement;
			const b = el.getBoundingClientRect();
			const mid = (b.top + b.bottom) / 2;
			const f = edgeFade(mid, r.top, r.bottom, zone, canUp, canDown);
			if (f === 0) {
				el.style.removeProperty('scale');
				el.style.removeProperty('filter');
			} else {
				el.style.scale = String(1 - MAX_SHRINK * f);
				el.style.filter = `opacity(${1 - MAX_FADE * f})`;
			}
		}
	}

	function schedule() {
		if (!frame) frame = requestAnimationFrame(apply);
	}

	box = scroller(node);
	box?.addEventListener('scroll', schedule, { passive: true });
	const ro = new ResizeObserver(schedule);
	ro.observe(node);
	if (box) ro.observe(box);
	const mo = new MutationObserver(schedule);
	mo.observe(node, { childList: true });
	schedule();

	return {
		update(next: boolean) {
			on = next;
			schedule();
		},
		destroy() {
			box?.removeEventListener('scroll', schedule);
			ro.disconnect();
			mo.disconnect();
			if (frame) cancelAnimationFrame(frame);
		}
	};
}
