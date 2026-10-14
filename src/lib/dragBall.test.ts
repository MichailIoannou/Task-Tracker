import { describe, expect, it } from 'vitest';
import { ballClips, finishFinite, unscaledRect } from './dragBall';

describe('finishFinite', () => {
	it('finishes finite animations and skips endless ones (finish() throws on them)', () => {
		const anim = (endTime: number) => {
			const a = {
				finished: false,
				effect: { getComputedTiming: () => ({ endTime }) },
				finish() {
					if (endTime === Infinity) throw new Error('InvalidStateError');
					a.finished = true;
				}
			};
			return a;
		};
		const pulse = anim(Infinity);
		const grow = anim(180);
		expect(() => finishFinite([pulse, grow])).not.toThrow();
		expect(grow.finished).toBe(true);
		expect(pulse.finished).toBe(false);
	});
});

describe('ballClips', () => {
	it('centres both circles on the grab point; the large one reaches the farthest corner', () => {
		const c = ballClips({ width: 300, height: 40 }, { x: 100, y: 10 }, 14);
		expect(c.ball).toBe('circle(14px at 100px 10px)');
		expect(c.full).toBe('circle(203px at 100px 10px)');
	});
});

describe('unscaledRect', () => {
	it('keeps the centre of a shrunk box and restores the full size', () => {
		const shrunk = { left: 10, top: 20, width: 80, height: 40 }; // centre (50, 40)
		const full = unscaledRect(shrunk, 100, 50);
		expect(full.left).toBe(0);
		expect(full.top).toBe(15);
		expect(full.width).toBe(100);
		expect(full.height).toBe(50);
	});
});
