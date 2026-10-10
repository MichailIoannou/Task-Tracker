import { describe, expect, it } from 'vitest';
import { tagNamesIn, toNewTask } from './textDrop';

const line = (title: string, tags: string[] = [], duration = 0) => ({ title, duration, tags });

describe('tagNamesIn', () => {
	it('lists each tag once ignoring case, in order of first use', () => {
		expect(tagNamesIn([line('a', ['Work', 'deep']), line('b', ['WORK', 'Home'])])).toEqual([
			'Work',
			'deep',
			'Home'
		]);
	});
	it('is empty without tags', () => {
		expect(tagNamesIn([line('a')])).toEqual([]);
	});
});

describe('toNewTask', () => {
	it('takes the zone status and date and maps tag names to ids ignoring case', () => {
		const ids = new Map([['work', 'w1']]);
		expect(toNewTask(line('Do it', ['Work'], 1.5), 'in-progress', '2026-10-09', ids)).toEqual({
			title: 'Do it',
			date: '2026-10-09',
			duration: 1.5,
			status: 'in-progress',
			tagIds: ['w1']
		});
	});
	it('keeps a null date', () => {
		expect(toNewTask(line('x'), 'todo', null, new Map()).date).toBeNull();
	});
});
