import { describe, expect, it } from 'vitest';
import { crossDayTasks, filterCrossDay, newestFirst, renameImpact, sharedDates } from './crossDay';
import type { Tag, Task } from './types';

const tag = (id: string, name = id): Tag => ({ id, name, color: 'nord8', track: true });
const task = (
	id: string,
	title: string,
	date: string | null,
	trackedSecs = 0,
	tagIds: string[] = []
): Task => ({ id, title, date, trackedSecs, tagIds }) as Task;

const tags = [tag('w', 'Work'), tag('b', 'Break')];
const tasks = [
	task('1', 'Write report', '2026-10-01', 600, ['w']),
	task('2', 'write  Report ', '2026-10-03', 300),
	task('3', 'Write report', null),
	task('4', 'Review', '2026-10-02', 60, ['w']),
	task('5', 'Break', '2026-10-03', 900, ['b']),
	task('6', 'Someday', null),
	task('7', 'Review', '2026-10-03', 60)
];

describe('newestFirst', () => {
	it('puts undated tasks first, then the newest date, keeping ties in order', () => {
		const days = [task('a', 'x', '2026-01-01'), task('b', 'x', null), task('c', 'x', '2026-02-01')];
		expect(newestFirst(days).map((t) => t.id)).toEqual(['b', 'c', 'a']);
	});
});

describe('crossDayTasks', () => {
	const list = crossDayTasks(tasks, tags, ['someday']);
	it('groups by title key, leaves breaks out and sorts by last use', () => {
		expect(list.map((t) => t.key)).toEqual(['review', 'write report', 'someday']);
	});
	it('sums tracked time, counts tags and gives the first and last dates', () => {
		const write = list.find((t) => t.key === 'write report')!;
		expect(write.days.map((d) => d.id)).toEqual(['3', '2', '1']);
		expect(write.title).toBe('Write report');
		expect(write.trackedSecs).toBe(900);
		expect(write.firstDate).toBe('2026-10-01');
		expect(write.lastDate).toBe('2026-10-03');
		expect(write.tagCounts).toEqual({ w: 1 });
	});
	it('marks hidden names and gives undated-only tasks no dates', () => {
		const someday = list.find((t) => t.key === 'someday')!;
		expect(someday.hidden).toBe(true);
		expect(someday.lastDate).toBeNull();
		expect(list.find((t) => t.key === 'review')!.hidden).toBe(false);
	});
});

describe('filterCrossDay', () => {
	const list = crossDayTasks(tasks, tags, ['someday']);
	it('matches the query in the name and keeps hidden tasks out unless asked', () => {
		expect(filterCrossDay(list, ' REPORT', false).map((t) => t.key)).toEqual(['write report']);
		expect(filterCrossDay(list, '', false).map((t) => t.key)).toEqual(['review', 'write report']);
		expect(filterCrossDay(list, 'some', true).map((t) => t.key)).toEqual(['someday']);
	});
});

describe('renameImpact and sharedDates', () => {
	const list = crossDayTasks(tasks, tags);
	it('names the task a rename would merge into and the days both have', () => {
		const r = renameImpact(list, 'write report', ' review');
		expect(r.target?.key).toBe('review');
		expect(r.shared).toEqual(['2026-10-03']);
	});
	it('has no target for a new name or a case-only rename', () => {
		expect(renameImpact(list, 'write report', 'Draft')).toEqual({ target: null, shared: [] });
		expect(renameImpact(list, 'write report', 'WRITE REPORT').target).toBeNull();
	});
	it('ignores undated days when comparing', () => {
		const [review, write] = list;
		expect(sharedDates(write, review)).toEqual(['2026-10-03']);
	});
});
