import { describe, expect, it } from 'vitest';
import { RESTING, settled, spotColor, step, target, TILE } from '$lib/glowIcon';

const box = { left: 100, top: 100, width: 52, height: 52 };

describe('glow icon', () => {
	it('rests with no cursor or a far one', () => {
		expect(target(null, box)).toEqual(RESTING);
		expect(target({ x: 500, y: 500 }, box)).toEqual(RESTING);
	});

	it('a cursor near the top middle keeps the static icon', () => {
		const g = target({ x: 126, y: 102 }, box);
		expect(g.spot).toBeCloseTo(0, 2);
		expect(g.rest).toBeCloseTo(1, 2);
	});

	it('a cursor on the bottom right pulls a full highlight there, kept inside the tile', () => {
		const g = target({ x: 152, y: 152 }, box);
		expect(g.spot).toBeGreaterThan(0.9);
		expect(g.rest).toBeCloseTo(1 - g.spot);
		expect(g.x).toBeLessThan(TILE);
		expect(g.y).toBeLessThan(TILE);
		expect(g.heat).toBeGreaterThan(0.9);
	});

	it('eases toward the target and settles', () => {
		const to = target({ x: 152, y: 152 }, box);
		let g = RESTING;
		g = step(g, to, 16);
		expect(g.spot).toBeGreaterThan(0);
		expect(g.spot).toBeLessThan(to.spot);
		for (let i = 0; i < 200; i++) g = step(g, to, 16);
		expect(settled(g, to)).toBe(true);
	});

	it('mixes the highlight colour', () => {
		expect(spotColor(0)).toBe('#434c5e');
		expect(spotColor(1)).toBe('#4c566a');
	});
});
