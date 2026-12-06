import { describe, expect, it } from 'vitest';
import {
	clickSelect,
	inOrder,
	isSelectClick,
	isTypingTarget,
	NO_SELECTION,
	pruneSelection,
	selectAll,
	selectionKey,
	type Selection
} from './selection';

const order = ['a', 'b', 'c', 'd', 'e'];
const ctrl = { ctrlKey: true, metaKey: false, shiftKey: false };
const cmd = { ctrlKey: false, metaKey: true, shiftKey: false };
const shift = { ctrlKey: false, metaKey: false, shiftKey: true };
const ctrlShift = { ctrlKey: true, metaKey: false, shiftKey: true };
const plain = { ctrlKey: false, metaKey: false, shiftKey: false };

describe('clickSelect', () => {
	it('Ctrl/Cmd+click adds an item, a second one removes it, and it becomes the anchor', () => {
		let sel = clickSelect(NO_SELECTION, 'b', ctrl, order);
		expect(sel).toEqual({ ids: ['b'], anchor: 'b' });
		sel = clickSelect(sel, 'd', cmd, order);
		expect(sel).toEqual({ ids: ['b', 'd'], anchor: 'd' });
		sel = clickSelect(sel, 'b', ctrl, order);
		expect(sel).toEqual({ ids: ['d'], anchor: 'b' });
	});

	it('Shift+click selects from the anchor to the item in visible order, either direction', () => {
		const start: Selection = { ids: ['b'], anchor: 'b' };
		expect(clickSelect(start, 'd', shift, order)).toEqual({ ids: ['b', 'c', 'd'], anchor: 'b' });
		expect(clickSelect(start, 'a', shift, order).ids).toEqual(['a', 'b']);
	});

	it('Shift+click replaces the selection; Ctrl+Shift+click adds the range', () => {
		const sel: Selection = { ids: ['e', 'b'], anchor: 'b' };
		expect(clickSelect(sel, 'c', shift, order).ids).toEqual(['b', 'c']);
		expect(clickSelect(sel, 'c', ctrlShift, order).ids).toEqual(['e', 'b', 'c']);
	});

	it('a second Shift+click re-ranges from the same anchor', () => {
		let sel: Selection = { ids: ['c'], anchor: 'c' };
		sel = clickSelect(sel, 'e', shift, order);
		sel = clickSelect(sel, 'a', shift, order);
		expect(sel).toEqual({ ids: ['a', 'b', 'c'], anchor: 'c' });
	});

	it('Shift+click with no anchor toggles the item', () => {
		expect(clickSelect(NO_SELECTION, 'c', shift, order)).toEqual({ ids: ['c'], anchor: 'c' });
	});

	it('the open item counts as selected and as the anchor when nothing else is', () => {
		expect(clickSelect(NO_SELECTION, 'c', ctrl, order, 'a').ids).toEqual(['a', 'c']);
		expect(clickSelect(NO_SELECTION, 'c', shift, order, 'a').ids).toEqual(['a', 'b', 'c']);
		// Ctrl+click on the open item itself takes it out.
		expect(clickSelect(NO_SELECTION, 'a', ctrl, order, 'a').ids).toEqual([]);
	});

	it('an anchor no longer in the list makes Shift+click a toggle', () => {
		const sel: Selection = { ids: ['b'], anchor: 'gone' };
		expect(clickSelect(sel, 'd', shift, order)).toEqual({ ids: ['b', 'd'], anchor: 'd' });
	});
});

describe('the other helpers', () => {
	it('isSelectClick is true for Ctrl, Cmd or Shift only', () => {
		expect([ctrl, cmd, shift, plain].map(isSelectClick)).toEqual([true, true, true, false]);
	});

	it('selectAll takes the visible order and keeps the anchor', () => {
		expect(selectAll({ ids: ['c'], anchor: 'c' }, order)).toEqual({ ids: order, anchor: 'c' });
		expect(selectAll(NO_SELECTION, order).anchor).toBe('a');
		expect(selectAll(NO_SELECTION, [])).toEqual({ ids: [], anchor: null });
	});

	it('pruneSelection drops ids that are gone and keeps the same object when nothing is', () => {
		const sel: Selection = { ids: ['a', 'c'], anchor: 'c' };
		expect(pruneSelection(sel, ['a', 'b', 'c'])).toBe(sel);
		expect(pruneSelection(sel, ['a'])).toEqual({ ids: ['a'], anchor: null });
	});

	it('inOrder sorts the ids by the list', () => {
		expect(inOrder(['d', 'a'], order)).toEqual(['a', 'd']);
	});
});

/** A stand-in for the element a key press comes from: `closest` finds the field it is in. */
function el(field: { tagName: string; type?: string; contenteditable?: string } | null) {
	return {
		closest: () =>
			field && {
				...field,
				getAttribute: (name: string) => (name === 'contenteditable' ? field.contenteditable : null)
			}
	} as unknown as Element;
}

const key = (k: string, target: Element | null, mods: Partial<KeyboardEvent> = {}) =>
	({
		key: k,
		target,
		ctrlKey: false,
		metaKey: false,
		altKey: false,
		shiftKey: false,
		...mods
	}) as KeyboardEvent;

describe('keys', () => {
	it('text fields and the notes editor are typing targets; checkboxes and other elements are not', () => {
		expect(isTypingTarget(el({ tagName: 'INPUT', type: 'text' }))).toBe(true);
		expect(isTypingTarget(el({ tagName: 'INPUT', type: 'search' }))).toBe(true);
		expect(isTypingTarget(el({ tagName: 'TEXTAREA' }))).toBe(true);
		expect(isTypingTarget(el({ tagName: 'DIV', contenteditable: 'true' }))).toBe(true);
		expect(isTypingTarget(el({ tagName: 'INPUT', type: 'checkbox' }))).toBe(false);
		expect(isTypingTarget(el(null))).toBe(false);
		expect(isTypingTarget(null)).toBe(false);
	});

	it('selectionKey reads Ctrl/Cmd+A, Esc and Delete outside fields only', () => {
		const body = el(null);
		expect(selectionKey(key('a', body, { ctrlKey: true }))).toBe('all');
		expect(selectionKey(key('A', body, { metaKey: true }))).toBe('all');
		expect(selectionKey(key('a', body))).toBe(null);
		expect(selectionKey(key('a', body, { ctrlKey: true, shiftKey: true }))).toBe(null);
		expect(selectionKey(key('Escape', body))).toBe('clear');
		expect(selectionKey(key('Delete', body))).toBe('delete');
		expect(selectionKey(key('Delete', body, { ctrlKey: true }))).toBe(null);
		expect(selectionKey(key('Delete', body, { altKey: true }))).toBe(null);
		const field = el({ tagName: 'INPUT', type: 'text' });
		expect(selectionKey(key('a', field, { ctrlKey: true }))).toBe(null);
		expect(selectionKey(key('Escape', field))).toBe(null);
	});
});
