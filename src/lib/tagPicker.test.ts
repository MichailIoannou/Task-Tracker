import { describe, expect, it } from 'vitest';
import { searchTags, tagKeyAction, type TagKeyState } from './tagPicker';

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
			then: 'select-active'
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

describe('searchTags', () => {
	const t = (id: string, name: string) => ({ id, name, color: 'nord8', track: true });
	const all = [
		t('1', 'Work'),
		t('2', 'Homework'),
		t('3', 'Break'),
		t('4', 'Gym'),
		t('5', 'Network')
	];
	it('matches by substring, ignoring case, in order', () => {
		expect(searchTags(all, 'WORK').map((x) => x.id)).toEqual(['1', '2', '5']);
	});
	it('finds nothing for an empty query and never offers Break', () => {
		expect(searchTags(all, '  ')).toEqual([]);
		expect(searchTags(all, 'brea')).toEqual([]);
	});
	it('caps the result at the limit', () => {
		expect(searchTags(all, 'work', 2)).toHaveLength(2);
	});
});
