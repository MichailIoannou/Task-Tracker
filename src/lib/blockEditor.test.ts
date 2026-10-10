import { describe, expect, it } from 'vitest';
import { filterSlashItems, slashItems, tidyMarkdown } from './blockEditor';

describe('filterSlashItems', () => {
	it('returns everything for an empty query', () => {
		expect(filterSlashItems('')).toEqual(slashItems);
		expect(filterSlashItems('  ')).toEqual(slashItems);
	});
	it('matches titles case-insensitively', () => {
		expect(filterSlashItems('HEAD').map((i) => i.id)).toEqual(['h1', 'h2', 'h3']);
	});
	it('matches keywords by prefix, after title matches', () => {
		expect(filterSlashItems('todo').map((i) => i.id)).toEqual(['todo']);
		expect(filterSlashItems('list').map((i) => i.id)).toEqual(['bullet', 'numbered', 'todo']);
	});
	it('returns nothing when nothing matches', () => {
		expect(filterSlashItems('zzz')).toEqual([]);
	});
});

describe('tidyMarkdown', () => {
	it('removes trailing double spaces from line breaks', () => {
		expect(tidyMarkdown('a  \nb  \nc')).toBe('a\nb\nc');
	});
	it('keeps them inside fenced code', () => {
		expect(tidyMarkdown('```\nx  \n```\ny  \nz')).toBe('```\nx  \n```\ny\nz');
	});
});
