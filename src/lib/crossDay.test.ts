import { describe, expect, it } from 'vitest';
import {
	crossDayTasks,
	duplicatePairs,
	mostUsed,
	filterCrossDay,
	newestFirst,
	pairKey,
	recencyGroups,
	renameImpact,
	sharedDates,
	similarTasks,
	sortCrossDay,
	usageWeeks
} from './crossDay';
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

describe('sortCrossDay', () => {
	const list = crossDayTasks(tasks, tags);
	it('keeps the last-used order', () => {
		expect(sortCrossDay(list, 'last-used')).toBe(list);
	});
	it('orders by name', () => {
		expect(sortCrossDay(list, 'name').map((t) => t.key)).toEqual([
			'review',
			'someday',
			'write report'
		]);
	});
	it('orders by most tracked, then name', () => {
		expect(sortCrossDay(list, 'tracked').map((t) => t.key)).toEqual([
			'write report',
			'review',
			'someday'
		]);
	});
});

describe('recencyGroups', () => {
	it('groups by the last date, relative to today, leaving out empty groups', () => {
		const list = crossDayTasks(
			[
				task('a', 'Now', '2026-10-07'),
				task('b', 'Week edge', '2026-09-30'),
				task('c', 'Month', '2026-09-20'),
				task('d', 'Old', '2026-06-01'),
				task('e', 'Undated', null)
			],
			[]
		);
		expect(
			recencyGroups(list, '2026-10-07').map((g) => [g.label, g.items.map((t) => t.key)])
		).toEqual([
			['This week', ['now']],
			['This month', ['week edge', 'month']],
			['Older', ['old']],
			['No date', ['undated']]
		]);
		expect(
			recencyGroups(crossDayTasks([task('a', 'x', null)], []), '2026-10-07').map((g) => g.label)
		).toEqual(['No date']);
	});
});

describe('similarTasks', () => {
	const list = crossDayTasks(
		[
			task('1', 'Standup', '2026-10-01'),
			task('2', 'Standup', '2026-10-02'),
			task('3', 'Stadnup', '2026-10-02'),
			task('4', 'Standups', '2026-10-03'),
			task('5', 'Daily standup', '2026-10-03'),
			task('6', 'abc', '2026-10-03'),
			task('7', 'abd', '2026-10-03')
		],
		[]
	);
	const of = (key: string, dismissed?: Set<string>) =>
		similarTasks(
			list.find((t) => t.key === key)!,
			list,
			dismissed
		).map((t) => t.key);
	it('finds names one edit or one swap apart, most days first', () => {
		expect(of('stadnup')).toEqual(['standup']);
		expect(of('standup').sort()).toEqual(['stadnup', 'standups']);
		expect(of('daily standup')).toEqual([]);
	});
	it('ignores short names', () => {
		expect(of('abc')).toEqual([]);
	});
	it('leaves out dismissed pairs, in either order', () => {
		expect(of('stadnup', new Set([pairKey('standup', 'stadnup')]))).toEqual([]);
		expect(pairKey('a', 'b')).toBe(pairKey('b', 'a'));
	});
});

describe('usageWeeks', () => {
	it('gives Monday-first weeks ending with the week of today, summing each day', () => {
		const weeks = usageWeeks(
			[
				task('a', 'x', '2026-10-07', 600),
				task('b', 'x', '2026-10-07', 60),
				task('c', 'x', '2026-09-29', 0),
				task('d', 'x', null, 99)
			],
			'2026-10-07',
			2
		);
		expect(weeks).toHaveLength(2);
		expect(weeks[0][0].date).toBe('2026-09-28');
		expect(weeks[1][6].date).toBe('2026-10-11');
		expect(weeks[1][2]).toEqual({ date: '2026-10-07', secs: 660, future: false });
		expect(weeks[0][1].secs).toBe(0);
		expect(weeks[0][0].secs).toBeNull();
		expect(weeks[1][3].future).toBe(true);
	});
});

describe('duplicatePairs', () => {
	const list = crossDayTasks(
		[
			task('1', 'Standup', '2026-10-01'),
			task('2', 'Standup', '2026-10-02'),
			task('3', 'Stadnup', '2026-10-03'),
			task('4', 'Review', '2026-10-03', 600)
		],
		[]
	);
	it('lists each pair once, smaller into bigger', () => {
		expect(duplicatePairs(list).map((p) => [p.small.key, p.big.key])).toEqual([
			['stadnup', 'standup']
		]);
	});
	it('leaves out dismissed pairs', () => {
		expect(duplicatePairs(list, new Set([pairKey('standup', 'stadnup')]))).toEqual([]);
	});
	it('orders the most used by days, then tracked time', () => {
		expect(mostUsed(list, 2).map((t) => t.key)).toEqual(['standup', 'review']);
	});
});
