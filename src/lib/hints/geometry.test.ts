import { describe, expect, it } from 'vitest';
import {
	bubblePath,
	cutout,
	cutoutRadius,
	GAP,
	MARGIN,
	placeCallout,
	scrimPath,
	TAIL,
	tailAlong
} from './geometry';

const view = { width: 1280, height: 800 };
const card = { width: 300, height: 110 };

describe('cutout', () => {
	it('grows the target by the pad', () => {
		expect(cutout({ x: 100, y: 100, width: 40, height: 20 }, 6, view)).toEqual({
			x: 94,
			y: 94,
			width: 52,
			height: 32
		});
	});

	it('stays 2 px inside the window', () => {
		expect(cutout({ x: 0, y: 0, width: 1280, height: 60 }, 4, view)).toEqual({
			x: 2,
			y: 2,
			width: 1276,
			height: 62
		});
	});

	it('round radius is half the smaller side; a radius never exceeds that', () => {
		const hole = { x: 0, y: 0, width: 60, height: 60 };
		expect(cutoutRadius(hole, 'round')).toBe(30);
		expect(cutoutRadius(hole, 10)).toBe(10);
		expect(cutoutRadius({ ...hole, height: 12 }, 10)).toBe(6);
	});
});

describe('placeCallout', () => {
	it('goes below when there is room, centred on the target, 8 px plus the tail from the cut-out', () => {
		const hole = { x: 500, y: 100, width: 100, height: 40 };
		const p = placeCallout(hole, card, view);
		expect(p).toEqual({ side: 'bottom', x: 400, y: 140 + GAP + TAIL });
	});

	it('goes above when there is no room below', () => {
		const hole = { x: 500, y: 700, width: 100, height: 40 };
		const p = placeCallout(hole, card, view);
		expect(p.side).toBe('top');
		expect(p.y).toBe(700 - GAP - TAIL - card.height);
	});

	it('goes right, then left, when neither above nor below fits', () => {
		const tall = { width: 300, height: 400 };
		expect(placeCallout({ x: 40, y: 380, width: 40, height: 40 }, tall, view).side).toBe('right');
		expect(placeCallout({ x: 1200, y: 380, width: 40, height: 40 }, tall, view).side).toBe('left');
	});

	it('when nothing fits, takes the roomier of below and above and stays on screen', () => {
		const small = { width: 380, height: 240 };
		const p = placeCallout(
			{ x: 330, y: 150, width: 40, height: 40 },
			{ width: 336, height: 160 },
			small
		);
		expect(p).toMatchObject({ side: 'top', y: 0 });
	});

	it('stays 12 px from the window edges', () => {
		const p = placeCallout({ x: 10, y: 100, width: 30, height: 30 }, card, view);
		expect(p.x).toBe(MARGIN);
		const q = placeCallout({ x: 1260, y: 100, width: 10, height: 30 }, card, view);
		expect(q.x).toBe(view.width - card.width - MARGIN);
	});

	it('takes a given placement', () => {
		expect(placeCallout({ x: 500, y: 100, width: 100, height: 40 }, card, view, 'right').side).toBe(
			'right'
		);
	});
});

describe('shapes', () => {
	it('the scrim is the window, plus the cut-out as a second sub-path', () => {
		expect(scrimPath({ width: 10, height: 10 }, null)).toBe('M0 0H10V10H0Z');
		const d = scrimPath(view, { x: 10, y: 10, width: 40, height: 20 }, 10);
		expect(d.match(/M/g)).toHaveLength(2);
		expect(d).toContain('M20 10H40A10 10');
	});

	it('the bubble is one closed path whose tail points the way of the target', () => {
		const below = bubblePath(card, 'bottom', 150);
		expect(below.match(/M/g)).toHaveLength(1);
		expect(below.endsWith('Z')).toBe(true);
		// Callout below the target: the tail is on its top edge, its tip above the box.
		expect(below).toContain(`L150 ${0.5 - TAIL}`);
		const above = bubblePath(card, 'top', 150);
		expect(above).toContain(`L150 ${card.height - 0.5 + TAIL}`);
		// No side: the welcome card, no tail.
		expect(bubblePath(card, null, 0)).not.toContain('L');
	});

	it('the tail keeps clear of the corners', () => {
		expect(bubblePath(card, 'bottom', 0)).toContain('L22 ');
		expect(bubblePath(card, 'bottom', 999)).toContain(`L${card.width - 22} `);
	});

	it('the tail points at the cut-out centre', () => {
		const hole = { x: 500, y: 100, width: 100, height: 40 };
		expect(tailAlong(hole, 'bottom', { x: 400, y: 157 })).toBe(150);
		expect(tailAlong(hole, 'right', { x: 617, y: 60 })).toBe(60);
	});
});
