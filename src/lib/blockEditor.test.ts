import { describe, expect, it } from 'vitest';
import {
	filterSlashItems,
	headingLevel,
	normalizeLinkHref,
	slashItems,
	tidyMarkdown
} from './blockEditor';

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

describe('normalizeLinkHref', () => {
	it('trims the address', () => {
		expect(normalizeLinkHref('  https://a.b/c \n')).toBe('https://a.b/c');
	});
	it('gives an empty string for blank input', () => {
		expect(normalizeLinkHref('   ')).toBe('');
	});
});

describe('headingLevel', () => {
	it('reads the level from the id', () => {
		expect(headingLevel('h1')).toBe(1);
		expect(headingLevel('h3')).toBe(3);
	});
});
