import { describe, expect, it } from 'vitest';
import { popupKeyAction } from './popupKeys';

const k = (key: string, mods: object = {}) => ({
	key,
	ctrlKey: false,
	altKey: false,
	metaKey: false,
	...mods
});

describe('popupKeyAction', () => {
	it('maps space, the duration keys (shifted or not) and letters', () => {
		expect(popupKeyAction(k(' '))).toBe('toggle-pause');
		for (const c of ['-', '_']) expect(popupKeyAction(k(c))).toBe('shorter');
		for (const c of ['=', '+']) expect(popupKeyAction(k(c))).toBe('longer');
		for (const c of ['a', 'Z', 'é']) expect(popupKeyAction(k(c))).toBe('type');
	});
	it('ignores other keys and modified keys', () => {
		for (const c of ['Enter', 'Escape', '1', 'Tab']) expect(popupKeyAction(k(c))).toBeNull();
		expect(popupKeyAction(k('a', { ctrlKey: true }))).toBeNull();
		expect(popupKeyAction(k(' ', { altKey: true }))).toBeNull();
	});
});
