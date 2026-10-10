import { describe, expect, it } from 'vitest';
import { ID_TYPE, beforeIdFor, clampTarget, dropKind, dropSide, dropTarget, lineY } from './dnd';

describe('dropSide', () => {
	const rect = { top: 100, height: 40 };
	it('is before in the top half and after in the bottom half', () => {
		expect(dropSide(101, rect)).toBe('before');
		expect(dropSide(119, rect)).toBe('before');
		expect(dropSide(120, rect)).toBe('after');
		expect(dropSide(139, rect)).toBe('after');
	});
});

describe('beforeIdFor', () => {
	const ids = ['a', 'b', 'c'];
	it('goes before the card itself or before the next one', () => {
		expect(beforeIdFor(ids, 1, 'before')).toBe('b');
		expect(beforeIdFor(ids, 1, 'after')).toBe('c');
	});
	it('is null (the end) after the last card', () => {
		expect(beforeIdFor(ids, 2, 'after')).toBeNull();
	});
});

describe('dropTarget and lineY', () => {
	const card = (top: number, height = 40) => ({ top, bottom: top + height, height });
	// Zone at 0; cards at 100-140, 150-190 (10px gap).
	const cards = [card(100), card(150)];
	const view = { top: 0, bottom: 500 };

	it('puts a pointer in the gap before the next card, with the line mid-gap', () => {
		const t = dropTarget(cards, 145);
		expect(t).toEqual({ index: 1, side: 'before' });
		expect(lineY(cards, t, 0, undefined, -1, view)).toBe(145);
	});
	it('goes before the first card when above it', () => {
		const t = dropTarget(cards, 50);
		expect(t).toEqual({ index: 0, side: 'before' });
		expect(lineY(cards, t, 0, undefined, -1, view)).toBe(96);
	});
	it('goes after the last card when below it', () => {
		const t = dropTarget(cards, 400);
		expect(t).toEqual({ index: 1, side: 'after' });
		expect(lineY(cards, t, 0, undefined, -1, view)).toBe(194);
	});
	it('has no target for an empty list and draws under the header or at 8', () => {
		expect(dropTarget([], 50)).toBeNull();
		expect(lineY([], null, 10, 60, -1, { top: 10, bottom: 300 })).toBe(56);
		expect(lineY([], null, 10, undefined, -1, { top: 10, bottom: 300 })).toBe(8);
	});
	it("hides the line in the dragged card's own slot", () => {
		expect(lineY(cards, { index: 0, side: 'before' }, 0, undefined, 0, view)).toBeNull();
		expect(lineY(cards, { index: 0, side: 'after' }, 0, undefined, 0, view)).toBeNull();
		expect(lineY(cards, { index: 1, side: 'before' }, 0, undefined, 0, view)).toBeNull();
		expect(lineY(cards, { index: 1, side: 'after' }, 0, undefined, 0, view)).not.toBeNull();
	});
	it('clamps the line into the visible list when cards are clipped', () => {
		const clipped = { top: 60, bottom: 300 };
		// Card clipped above the list top, and one running past its bottom.
		expect(lineY([card(20)], { index: 0, side: 'before' }, 0, undefined, -1, clipped)).toBe(60);
		expect(lineY([card(280, 100)], { index: 0, side: 'after' }, 0, undefined, -1, clipped)).toBe(
			300
		);
	});
});

describe('dropKind', () => {
	it('treats a task id as a task, even with text attached', () => {
		expect(dropKind([ID_TYPE, 'text/plain'], true)).toBe('task');
		expect(dropKind([ID_TYPE, 'text/plain'], false)).toBe('task');
	});
	it('takes plain text only when the zone wants it', () => {
		expect(dropKind(['text/plain'], true)).toBe('text');
		expect(dropKind(['text/plain'], false)).toBeNull();
	});
	it('ignores text over a field, files and unrelated types', () => {
		expect(dropKind(['text/plain'], true, true)).toBeNull();
		expect(dropKind(['Files', 'text/plain'], true)).toBeNull();
		expect(dropKind(['text/uri-list'], true)).toBeNull();
	});
});

describe('clampTarget', () => {
	it('moves a drop above the pinned cards to just after them', () => {
		expect(clampTarget({ index: 0, side: 'before' }, 2)).toEqual({ index: 1, side: 'after' });
		expect(clampTarget({ index: 1, side: 'before' }, 2)).toEqual({ index: 1, side: 'after' });
		expect(clampTarget({ index: 0, side: 'after' }, 2)).toEqual({ index: 1, side: 'after' });
	});
	it('leaves drops at or below the first free slot alone', () => {
		expect(clampTarget({ index: 1, side: 'after' }, 2)).toEqual({ index: 1, side: 'after' });
		expect(clampTarget({ index: 2, side: 'before' }, 2)).toEqual({ index: 2, side: 'before' });
		expect(clampTarget({ index: 0, side: 'before' }, 0)).toEqual({ index: 0, side: 'before' });
	});
	it('gives no target when nothing can be placed by position', () => {
		expect(clampTarget({ index: 2, side: 'before' }, null)).toBeNull();
		expect(clampTarget(null, 1)).toBeNull();
	});
});
