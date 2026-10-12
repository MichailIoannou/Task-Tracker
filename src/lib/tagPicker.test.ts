import { describe, expect, it } from 'vitest';
import { tagKeyAction, type TagKeyState } from './tagPicker';

const base: TagKeyState = {
	key: 'a',
	query: '',
	matchCount: 0,
	active: 0,
	canCreate: false,
	selectedCount: 0
};
const press = (key: string, over: Partial<TagKeyState> = {}) =>
	tagKeyAction({ ...base, key, ...over });

describe('tagKeyAction', () => {
	it('Backspace removes the last tag only when the search is empty and something is selected', () => {
		expect(press('Backspace', { selectedCount: 2 })).toEqual({ type: 'remove-last' });
		expect(press('Backspace', { selectedCount: 0 })).toEqual({ type: 'none' });
		expect(press('Backspace', { query: 'w', selectedCount: 2 })).toEqual({ type: 'none' });
	});

	it('Enter with an empty search is left alone', () => {
		expect(press('Enter', { query: '  ', matchCount: 3 })).toEqual({ type: 'none' });
	});

	it('Enter selects the first match when there is one', () => {
		expect(press('Enter', { query: 'wo', matchCount: 1, canCreate: true })).toEqual({
			type: 'enter',
			then: 'select-first'
		});
	});

	it('Enter creates when nothing matches and the name is new', () => {
		expect(press('Enter', { query: 'New', canCreate: true })).toEqual({
			type: 'enter',
			then: 'create'
		});
	});

	it('Enter with no match and no create is consumed and does nothing', () => {
		expect(press('Enter', { query: 'Work' })).toEqual({
			type: 'enter',
			then: 'nothing'
		});
	});

	it('Up/Down move the hovered option and wrap around', () => {
		expect(press('ArrowDown', { matchCount: 3 })).toEqual({ type: 'move', index: 1 });
		expect(press('ArrowDown', { matchCount: 3, active: 2 })).toEqual({ type: 'move', index: 0 });
		expect(press('ArrowUp', { matchCount: 3 })).toEqual({ type: 'move', index: 2 });
		expect(press('ArrowDown')).toEqual({ type: 'none' });
	});

	it('Up/Down step from the clamped position when the filtered list is shorter', () => {
		// The component clamps `active` to the shrinking match list before calling this.
		expect(press('ArrowDown', { query: 'wo', matchCount: 2, active: 1 })).toEqual({
			type: 'move',
			index: 0
		});
		expect(press('ArrowUp', { query: 'wo', matchCount: 2, active: 0 })).toEqual({
			type: 'move',
			index: 1
		});
	});

	it('other keys do nothing', () => {
		expect(press('a', { query: 'a', matchCount: 1 })).toEqual({ type: 'none' });
	});
});
