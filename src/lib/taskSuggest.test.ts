import { describe, expect, it } from 'vitest';
import {
	exactPastTask,
	existingTagIds,
	pastTasks,
	suggestTasks,
	withoutHidden
} from './taskSuggest';
import type { Tag, Task } from './types';

const tag = (id: string, name = id): Tag => ({ id, name, color: 'nord8', track: true });
const task = (id: string, title: string, updatedAt: string, tagIds: string[] = []): Task =>
	({ id, title, tagIds, updatedAt }) as Task;

const tags = [tag('w', 'Work'), tag('b', 'Break')];
const tasks = [
	task('1', 'Write report', '2026-01-01T00:00:00Z', ['w']),
	task('2', 'write  Report', '2026-02-01T00:00:00Z', []),
	task('3', 'Review report', '2026-03-01T00:00:00Z'),
	task('4', 'Report bugs', '2026-01-15T00:00:00Z', ['w']),
	task('5', 'Break', '2026-04-01T00:00:00Z', ['b'])
];

describe('pastTasks', () => {
	const past = pastTasks(tasks, tags);
	it('keeps one task per name, the newest, and drops breaks', () => {
		expect(past.map((t) => t.id)).toEqual(['3', '2', '4']);
	});
});

describe('withoutHidden', () => {
	const past = pastTasks(tasks, tags);
	it('drops the names hidden from autocomplete, by key', () => {
		expect(withoutHidden(past, ['write report']).map((t) => t.id)).toEqual(['3', '4']);
		expect(withoutHidden(past, [])).toBe(past);
	});
});

describe('suggestTasks', () => {
	const past = pastTasks(tasks, tags);
	it('puts names starting with the query before names containing it', () => {
		expect(suggestTasks(past, 'report').map((t) => t.id)).toEqual(['4', '3', '2']);
	});
	it('ignores case and surrounding space, and a blank query suggests nothing', () => {
		expect(suggestTasks(past, '  REVIEW ').map((t) => t.id)).toEqual(['3']);
		expect(suggestTasks(past, '   ')).toEqual([]);
	});
	it('respects the limit', () => {
		expect(suggestTasks(past, 'r', 2)).toHaveLength(2);
	});
});

describe('exactPastTask', () => {
	const past = pastTasks(tasks, tags);
	it('finds the newest task of that name ignoring case and spacing', () => {
		expect(exactPastTask(past, 'WRITE report')?.id).toBe('2');
		expect(exactPastTask(past, 'write')).toBeUndefined();
		expect(exactPastTask(past, '')).toBeUndefined();
	});
});

describe('existingTagIds', () => {
	it('drops tags that were deleted', () => {
		expect(existingTagIds(task('x', 'a', '', ['w', 'gone']), tags)).toEqual(['w']);
		expect(existingTagIds(undefined, tags)).toEqual([]);
	});
});
