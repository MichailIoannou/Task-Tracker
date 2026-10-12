import { describe, expect, it } from 'vitest';
import { edgeFade } from './wheel';

// A box from 0 to 100, edge zone 20.
describe('edgeFade', () => {
	it('fades a card near the top edge only when there is more to scroll up', () => {
		expect(edgeFade(5, 0, 100, 20, true, true)).toBeCloseTo(0.75);
		expect(edgeFade(5, 0, 100, 20, false, true)).toBe(0);
	});

	it('fades a card near the bottom edge only when there is more to scroll down', () => {
		expect(edgeFade(95, 0, 100, 20, true, true)).toBeCloseTo(0.75);
		expect(edgeFade(95, 0, 100, 20, true, false)).toBe(0);
	});

	it('leaves a card in the middle alone and clamps at full strength', () => {
		expect(edgeFade(50, 0, 100, 20, true, true)).toBe(0);
		expect(edgeFade(0, 0, 100, 20, true, true)).toBe(1);
	});
});
