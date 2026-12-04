import { describe, expect, it } from 'vitest';
import { NameSelection } from './nameSelection.svelte';

const ctrl = { ctrlKey: true, metaKey: false, shiftKey: false };
const shift = { ctrlKey: false, metaKey: false, shiftKey: true };
const plain = { ctrlKey: false, metaKey: false, shiftKey: false };

/** A list of names a-e with `open` as the open name; `opened` records what the list opened. */
function list(open: string | null = null) {
	const state = { open, opened: [] as (string | null)[] };
	const names = new NameSelection(
		() => ['a', 'b', 'c', 'd', 'e'],
		() => state.open,
		(key) => {
			state.open = key;
			state.opened.push(key);
		}
	);
	return { names, state };
}

describe('NameSelection', () => {
	it('a plain click opens one name; Ctrl+click adds a second to the open one', () => {
		const { names, state } = list();
		names.click(plain, 'b');
		expect(state.open).toBe('b');
		expect(names.multi).toBe(false);
		names.click(ctrl, 'd');
		expect(names.multi).toBe(true);
		expect(names.picks.ids).toEqual(['b', 'd']);
		expect(names.isPicked('b') && names.isPicked('d') && !names.isPicked('c')).toBe(true);
	});

	it('Shift+click ranges from the open name; taking all but one out opens that one', () => {
		const { names, state } = list('b');
		names.click(shift, 'd');
		expect(names.picks.ids).toEqual(['b', 'c', 'd']);
		names.deselect('c');
		names.deselect('d');
		expect(names.multi).toBe(false);
		expect(state.open).toBe('b');
	});

	it('Ctrl+click on the only open name closes it', () => {
		const { names, state } = list('c');
		names.click(ctrl, 'c');
		expect(state.open).toBe(null);
	});

	it('lists the picked names in list order, then hidden ones', () => {
		const { names } = list('e');
		names.click(ctrl, 'a');
		expect(names.pickedIn(['a', 'b', 'c', 'd', 'e', 'z'])).toEqual(['a', 'e']);
	});

	it('prune drops names that are gone and opens the one left', () => {
		const { names, state } = list('a');
		names.click(ctrl, 'b');
		names.prune(['b', 'c']);
		expect(names.multi).toBe(false);
		expect(state.open).toBe('b');
	});

	it('Ctrl+A selects every name, Esc clears a selection', () => {
		const { names } = list();
		const key = (k: string, mods = {}) =>
			({
				key: k,
				target: null,
				ctrlKey: false,
				metaKey: false,
				altKey: false,
				shiftKey: false,
				...mods
			}) as KeyboardEvent;
		expect(names.key(key('a', { ctrlKey: true }))).toBe(true);
		expect(names.picks.ids).toEqual(['a', 'b', 'c', 'd', 'e']);
		expect(names.key(key('Escape'))).toBe(true);
		expect(names.multi).toBe(false);
		// Esc with nothing selected is left to the app.
		expect(names.key(key('Escape'))).toBe(false);
	});
});
