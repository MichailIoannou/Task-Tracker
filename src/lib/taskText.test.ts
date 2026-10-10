import { describe, expect, it } from 'vitest';
import { formatTasks, parseTasks } from '$lib/taskText';
import type { Tag } from '$lib/types';

const tags: Tag[] = [
	{ id: 'w', name: 'Work', color: 'nord8', track: true },
	{ id: 'd', name: 'Deep focus', color: 'nord9', track: true }
];

describe('formatTasks', () => {
	it('writes title, duration and tag names', () => {
		const text = formatTasks(
			[{ title: 'Write the report', duration: 1.5, tagIds: ['w', 'd'] }],
			tags
		);
		expect(text).toBe('Write the report (1:30) [Work, Deep focus]');
	});

	it('leaves out the duration when it is 0 and the brackets when there are no tags', () => {
		const text = formatTasks(
			[
				{ title: 'Call the bank', duration: 0.25, tagIds: [] },
				{ title: 'Buy milk', duration: 0, tagIds: [] },
				{ title: 'Inbox', duration: 0, tagIds: ['w'] }
			],
			tags
		);
		expect(text).toBe('Call the bank (0:15)\nBuy milk\nInbox [Work]');
	});

	it('skips tag ids that are not in the tag list', () => {
		const text = formatTasks([{ title: 'Mixed', duration: 0, tagIds: ['gone', 'w'] }], tags);
		expect(text).toBe('Mixed [Work]');
	});

	it('keeps the given task order', () => {
		const text = formatTasks(
			[
				{ title: 'B', duration: 0, tagIds: [] },
				{ title: 'A', duration: 0, tagIds: [] }
			],
			tags
		);
		expect(text).toBe('B\nA');
	});
});

describe('parseTasks', () => {
	it('reads a title alone', () => {
		expect(parseTasks('Buy milk')).toEqual([{ title: 'Buy milk', duration: 0, tags: [] }]);
	});

	it('reads the duration in parentheses in any format parseDuration accepts', () => {
		expect(parseTasks('A (1:30)')[0].duration).toBe(1.5);
		expect(parseTasks('A (1.5)')[0].duration).toBe(1.5);
		expect(parseTasks('A (90m)')[0].duration).toBe(1.5);
	});

	it('leaves parentheses in the title when parseDuration rejects them', () => {
		expect(parseTasks('Call Anna (urgent)')).toEqual([
			{ title: 'Call Anna (urgent)', duration: 0, tags: [] }
		]);
	});

	it('reads tag names, trimming them and dropping empty ones', () => {
		expect(parseTasks('A [ Work ,, , Home ]')[0].tags).toEqual(['Work', 'Home']);
		expect(parseTasks('A []')[0]).toEqual({ title: 'A', duration: 0, tags: [] });
	});

	it('drops duplicate tag names ignoring case, keeping the first spelling', () => {
		expect(parseTasks('A [Work, work, WORK, Home]')[0].tags).toEqual(['Work', 'Home']);
	});

	it('reads tags without a duration and a duration without tags', () => {
		expect(parseTasks('A [Work]')[0]).toEqual({ title: 'A', duration: 0, tags: ['Work'] });
		expect(parseTasks('A (0:15)')[0]).toEqual({ title: 'A', duration: 0.25, tags: [] });
	});

	it('takes the duration just before the tags', () => {
		expect(parseTasks('Write the report (1:30) [Work]')[0]).toEqual({
			title: 'Write the report',
			duration: 1.5,
			tags: ['Work']
		});
	});

	it('strips one leading list marker', () => {
		const titles = parseTasks('- A\n* B\n• C\n1. D\n2) E').map((l) => l.title);
		expect(titles).toEqual(['A', 'B', 'C', 'D', 'E']);
	});

	it('strips a Markdown checkbox after the marker', () => {
		const titles = parseTasks('- [ ] Open\n- [x] Done\n* [X] Also done').map((l) => l.title);
		expect(titles).toEqual(['Open', 'Done', 'Also done']);
	});

	it('does not treat a number without a following space as a marker', () => {
		expect(parseTasks('1.5 hours of reading')[0].title).toBe('1.5 hours of reading');
	});

	it('trims lines and skips blank ones', () => {
		expect(parseTasks('  A  \n\n   \n B ').map((l) => l.title)).toEqual(['A', 'B']);
	});

	it('skips lines that hold no title', () => {
		expect(parseTasks('(1:30)\n[Work]\n- \n- [ ]\nKeep')).toEqual([
			{ title: 'Keep', duration: 0, tags: [] }
		]);
	});

	it('accepts Windows line endings', () => {
		expect(parseTasks('Buy milk\r\nCall the bank (0:15)\r\n')).toEqual([
			{ title: 'Buy milk', duration: 0, tags: [] },
			{ title: 'Call the bank', duration: 0.25, tags: [] }
		]);
	});
});

describe('round trip', () => {
	it('gives back the same titles, durations and tag names', () => {
		const tasks = [
			{ title: 'Write the report', duration: 1.5, tagIds: ['w', 'd'] },
			{ title: 'Call the bank', duration: 0.25, tagIds: [] },
			{ title: 'Buy milk', duration: 0, tagIds: ['d'] }
		];
		const parsed = parseTasks(formatTasks(tasks, tags));
		expect(parsed).toEqual([
			{ title: 'Write the report', duration: 1.5, tags: ['Work', 'Deep focus'] },
			{ title: 'Call the bank', duration: 0.25, tags: [] },
			{ title: 'Buy milk', duration: 0, tags: ['Deep focus'] }
		]);
	});
});
