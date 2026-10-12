import { describe, expect, it } from 'vitest';
import { titleEdit } from './rename';

describe('titleEdit', () => {
	it('trims the new title', () => expect(titleEdit('a', '  b ')).toBe('b'));
	it('refuses an empty title', () => expect(titleEdit('a', '   ')).toBeNull());
	it('skips an unchanged title', () => expect(titleEdit('a', ' a ')).toBeNull());
});
