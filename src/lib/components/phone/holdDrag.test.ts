import { describe, expect, it } from 'vitest';
import { hitTest, IDLE, movedBeyond, step, type HoldState } from './holdDrag';

describe('step', () => {
	const pending = step(IDLE, { type: 'down', x: 10, y: 10 });

	it('a press is pending, and the hold timer starts the drag', () => {
		expect(pending.phase).toBe('pending');
		expect(step(pending, { type: 'hold' }).phase).toBe('dragging');
	});
	it('a small wobble keeps it pending, a bigger move (scroll) abandons it', () => {
		expect(step(pending, { type: 'move', x: 14, y: 14 }).phase).toBe('pending');
		expect(step(pending, { type: 'move', x: 10, y: 30 })).toEqual(IDLE);
	});
	it('a hold after abandoning does nothing', () => {
		const gone = step(pending, { type: 'move', x: 10, y: 30 });
		expect(step(gone, { type: 'hold' }).phase).toBe('idle');
	});
	it('moving while dragging stays dragging; up and cancel end it', () => {
		const drag: HoldState = step(pending, { type: 'hold' });
		expect(step(drag, { type: 'move', x: 200, y: 300 }).phase).toBe('dragging');
		expect(step(drag, { type: 'up' })).toEqual(IDLE);
		expect(step(drag, { type: 'cancel' })).toEqual(IDLE);
		expect(step(pending, { type: 'up' })).toEqual(IDLE);
	});
});

describe('movedBeyond', () => {
	it('uses the straight-line distance', () => {
		expect(movedBeyond({ x: 0, y: 0 }, { x: 6, y: 6 })).toBe(true); // 8.49
		expect(movedBeyond({ x: 0, y: 0 }, { x: 8, y: 0 })).toBe(false);
	});
});

describe('hitTest', () => {
	const rects = [
		{ id: 'todo', left: 0, top: 0, right: 100, bottom: 50 },
		{ id: 'done', left: 100, top: 0, right: 200, bottom: 50 }
	];
	it('finds the target under the point', () => {
		expect(hitTest(rects, 150, 25)).toBe('done');
		expect(hitTest(rects, 10, 49)).toBe('todo');
	});
	it('is null outside every target', () => {
		expect(hitTest(rects, 150, 80)).toBeNull();
		expect(hitTest([], 1, 1)).toBeNull();
	});
});
