import { describe, expect, it } from 'vitest';
import { createTaskSuggest, moveHighlight } from './taskSuggest.svelte';
import type { Task } from './types';

const task = (id: string, title: string): Task =>
	({ id, title, tagIds: [], updatedAt: '2026-01-01T00:00:00Z' }) as unknown as Task;

describe('moveHighlight', () => {
	it('Down from no highlight picks the first, Up the last', () => {
		expect(moveHighlight(-1, 3, 'ArrowDown')).toBe(0);
		expect(moveHighlight(-1, 3, 'ArrowUp')).toBe(2);
	});
	it('Up from the first goes back to no highlight, then wraps to the last', () => {
		expect(moveHighlight(0, 3, 'ArrowUp')).toBe(-1);
		expect(moveHighlight(-1, 3, 'ArrowUp')).toBe(2);
	});
	it('Down from the last wraps to the first', () =>
		expect(moveHighlight(2, 3, 'ArrowDown')).toBe(0));
	it('moves one row otherwise', () => {
		expect(moveHighlight(0, 3, 'ArrowDown')).toBe(1);
		expect(moveHighlight(2, 3, 'ArrowUp')).toBe(1);
	});
	it('stays at none without rows', () => expect(moveHighlight(-1, 0, 'ArrowDown')).toBe(-1));
});

describe('createTaskSuggest', () => {
	const tasks = [task('a', 'Write report'), task('b', 'Write mail'), task('c', 'Read')];
	it('suggests, finds the exact name and moves the highlight', () => {
		const s = createTaskSuggest({ tasks: () => tasks, tags: () => [], text: () => 'write' });
		expect(s.suggestions.map((t) => t.id)).toEqual(['a', 'b']);
		expect(s.exact).toBeUndefined();
		s.move('ArrowUp');
		expect(s.highlight).toBe(1);
		s.move('ArrowDown');
		expect(s.highlight).toBe(0);
		s.clearHighlight();
		expect(s.highlight).toBe(-1);
		expect(s.tagIdsFor(' READ ')).toEqual([]);
	});
	it('finds the exact name ignoring case and spacing', () => {
		const s = createTaskSuggest({ tasks: () => tasks, tags: () => [], text: () => ' READ ' });
		expect(s.exact?.id).toBe('c');
	});
	it('offers nothing while hidden', () => {
		const s = createTaskSuggest({
			tasks: () => tasks,
			tags: () => [],
			text: () => 'write',
			hidden: () => true
		});
		expect(s.suggestions).toEqual([]);
	});
});
