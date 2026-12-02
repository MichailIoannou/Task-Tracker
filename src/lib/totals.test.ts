import { describe, expect, it } from 'vitest';
import {
	dayHours,
	dayTagHours,
	mergeByTitle,
	secsByTag,
	spentSecs,
	sumHours,
	sumSecs,
	tagsOf,
	taskSecs,
	tasksByDate
} from '$lib/totals';
import type { Tag, Task, Timer } from '$lib/types';

const tag = (id: string, name: string, track = true): Tag => ({
	id,
	name,
	color: 'nord8',
	track
});
/** A task tracked for `hours` (its plan is 2 h, which must never count). */
const task = (hours: number, tagIds: string[] = []) =>
	({
		id: `t${hours}-${tagIds.join()}`,
		tracked: true,
		trackedSecs: hours * 3600,
		duration: 2,
		tagIds
	}) as unknown as Task;

describe('sumHours', () => {
	it('sums everything when there are no tags', () => {
		expect(sumHours([task(1), task(0.5, ['x'])], [])).toBe(1.5);
	});

	it('leaves out tasks whose tag has Track off', () => {
		const tags = [tag('b', 'Break', false), tag('w', 'Work')];
		expect(sumHours([task(1, ['w']), task(0.5, ['b'])], tags)).toBe(1);
		expect(sumHours([task(3, ['w', 'b']), task(1, ['w'])], tags)).toBe(1);
	});

	it('treats Other like any tag: counted unless Track is switched off', () => {
		expect(sumHours([task(1), task(2, ['o'])], [tag('o', 'Other')])).toBe(3);
		expect(sumHours([task(1), task(2, ['o'])], [tag('o', 'Other', false)])).toBe(1);
	});
});

describe('mergeByTitle', () => {
	const named = (title: string, hours: number, tagIds: string[] = []) =>
		({ title, tracked: true, trackedSecs: hours * 3600, duration: 2, tagIds }) as unknown as Task;

	it('merges same-named tasks and adds up their hours', () => {
		expect(mergeByTitle([named('Review', 1), named('Review', 0.5)])).toEqual([
			{ title: 'Review', hours: 1.5, tagIds: [] }
		]);
	});

	it('matches ignoring case and surrounding whitespace, keeping the first title', () => {
		const merged = mergeByTitle([named('Standup', 0.25), named('  standup ', 0.25)]);
		expect(merged).toEqual([{ title: 'Standup', hours: 0.5, tagIds: [] }]);
	});

	it('unions tags without duplicates', () => {
		const merged = mergeByTitle([named('A', 1, ['x', 'y']), named('a', 1, ['y', 'z'])]);
		expect(merged[0].tagIds).toEqual(['x', 'y', 'z']);
	});

	it('sorts by hours, largest first', () => {
		const merged = mergeByTitle([named('Small', 1), named('Big', 2), named('Small', 0.5)]);
		expect(merged.map((m) => m.title)).toEqual(['Big', 'Small']);
	});
});

describe('exact tracked time', () => {
	const tracked = (id: string, trackedSecs: number, duration: number) =>
		({ id, tracked: true, trackedSecs, duration, tagIds: [] }) as unknown as Task;

	it('rounds the sum, not the parts', () => {
		// 20 s + 20 s + 20 s are each 0:00 rounded, together 0:01
		const tasks = [tracked('a', 20, 0), tracked('b', 20, 0), tracked('c', 20, 0)];
		expect(sumSecs(tasks, [])).toBe(60);
		expect(sumHours(tasks, [])).toBe(1 / 60);
	});

	it('counts the live time of the task being timed, never its plan', () => {
		const planned = {
			id: 'p',
			tracked: false,
			trackedSecs: 0,
			stretches: [],
			duration: 0.5,
			tagIds: []
		} as unknown as Task;
		const running = tracked('r', 1200, 0.5);
		const timer = {
			taskId: 'r',
			elapsedSecs: 1500,
			plannedSecs: 1800,
			isBreak: false,
			resumeTaskId: null
		} as Timer;
		expect(sumSecs([planned, running], [], null)).toBe(1200);
		expect(sumSecs([planned, running], [], timer)).toBe(1500);
		expect(sumHours([planned, running], [], timer)).toBe(25 / 60);
	});

	it("the total equals the sum of each card's spent time while a task runs", () => {
		const a = tracked('a', 300, 1);
		const r = tracked('r', 1200, 0.5);
		const n = {
			id: 'n',
			tracked: false,
			trackedSecs: 0,
			duration: 1,
			tagIds: []
		} as unknown as Task;
		const timer = {
			taskId: 'r',
			elapsedSecs: 1500,
			plannedSecs: 1800,
			isBreak: false,
			resumeTaskId: null
		} as Timer;
		const tasks = [a, r, n];
		const cards = tasks.reduce((sum, t) => sum + spentSecs(t, timer), 0);
		expect(sumSecs(tasks, [], timer)).toBe(cards);
		expect(cards).toBe(300 + 1500);
	});

	it('taskSecs is the tracked time: a never-tracked task counts 0, the running task its live time', () => {
		const never = {
			id: 'n',
			tracked: false,
			trackedSecs: 0,
			duration: 1,
			tagIds: []
		} as unknown as Task;
		const timer = {
			taskId: 'n',
			elapsedSecs: 90,
			plannedSecs: 3600,
			isBreak: false,
			resumeTaskId: null
		} as Timer;
		expect(taskSecs(never, null)).toBe(0);
		expect(taskSecs(never, timer)).toBe(90);
	});

	it('adds exact times in a merged line before rounding', () => {
		const merged = mergeByTitle(
			[tracked('a', 300, 0), tracked('b', 600, 0.25)].map((t) => ({ ...t, title: 'X' }))
		);
		expect(merged[0].hours).toBe(0.25);
	});
});

describe('spentSecs', () => {
	const task = { id: 't', trackedSecs: 1200 } as Task;
	const timer = (taskId: string, elapsedSecs: number, isBreak = false) =>
		({ taskId, elapsedSecs, plannedSecs: 1800, isBreak, resumeTaskId: null }) as Timer;

	it('is the stored tracked time when the task is not being timed', () => {
		expect(spentSecs(task, null)).toBe(1200);
		expect(spentSecs(task, timer('other', 300))).toBe(1200);
		expect(spentSecs(task, timer('t', 900, true))).toBe(1200);
	});

	it('is the live elapsed time of the timer while the task is being timed', () => {
		expect(spentSecs(task, timer('t', 1234))).toBe(1234);
	});

	it('after a short stretch on A went to B: A has nothing, B shows the carried seconds, never the plan', () => {
		const a = { id: 'a', trackedSecs: 0, tracked: false, duration: 0.25 } as Task;
		const b = { id: 'b', trackedSecs: 0, tracked: false, duration: 0.5 } as Task;
		const t = timer('b', 30 + 90);
		expect(spentSecs(a, t)).toBe(0);
		expect(spentSecs(b, t)).toBe(120);
		// once B is paused the stored time is what was shown
		expect(spentSecs({ ...b, trackedSecs: 120 }, null)).toBe(120);
	});
});

describe('tagsOf', () => {
	it('returns the tags of the task in its order, skipping unknown ids', () => {
		const tags = [tag('a', 'Work'), tag('b', 'Break', false), tag('c', 'Home')];
		expect(tagsOf({ tagIds: ['c', 'x', 'a'] }, tags)).toEqual([tags[2], tags[0]]);
		expect(tagsOf({ tagIds: [] }, tags)).toEqual([]);
	});
});

describe('tag rows and day totals follow the header', () => {
	const tags = [tag('b', 'Break', false), tag('w', 'Work'), tag('h', 'Home')];
	const at = (id: string, hours: number, tagIds: string[], date: string | null = '2026-10-10') =>
		({
			id,
			tracked: true,
			trackedSecs: hours * 3600,
			duration: 2,
			tagIds,
			date
		}) as unknown as Task;

	it('leaves Track-off tasks out of the tag and untagged rows, so they add up to the header', () => {
		const tasks = [at('a', 1, ['w']), at('b', 2, ['b']), at('c', 0.5, []), at('d', 3, ['w', 'b'])];
		const { byTag, untagged } = secsByTag(tasks, tags);
		expect(byTag.get('w')).toBe(3600);
		expect(byTag.has('b')).toBe(false);
		expect(untagged).toBe(1800);
		expect(byTag.get('w')! + untagged).toBe(sumSecs(tasks, tags));
	});

	it('counts a running task at its live time in the rows too', () => {
		const tasks = [at('r', 1, ['w'])];
		const timer = {
			taskId: 'r',
			elapsedSecs: 900,
			plannedSecs: 3600,
			isBreak: false,
			resumeTaskId: null
		} as Timer;
		expect(secsByTag(tasks, tags, timer).byTag.get('w')).toBe(900);
	});

	it('groups by date from the tasks alone, leaving undated tasks out, and sums each day', () => {
		const tasks = [at('a', 1, ['w']), at('b', 0.5, [], '2026-10-11'), at('c', 1, ['h'], null)];
		const byDate = tasksByDate(tasks);
		expect([...byDate.keys()]).toEqual(['2026-10-10', '2026-10-11']);
		expect(dayHours(byDate, tags)).toEqual(
			new Map([
				['2026-10-10', 1],
				['2026-10-11', 0.5]
			])
		);
	});
});

describe('dayTagHours', () => {
	const work = tag('w', 'Work');
	const home = tag('h', 'Home');
	const brk = tag('b', 'Break', false);
	const tags = [brk, work, home];
	const on = (date: string, id: string, hours: number, tagIds: string[] = []) =>
		({ ...task(hours, tagIds), id, date }) as Task;

	it('gives each day its hours per tag, largest first, untagged last, and the day total', () => {
		const tasks = [
			on('d1', 'a', 1, ['w']),
			on('d1', 'b', 0.5, ['w', 'h']),
			on('d1', 'c', 2, ['h']),
			on('d1', 'd', 0.25),
			on('d2', 'e', 1, ['w'])
		];
		expect(dayTagHours(tasks, ['d1', 'd2'], tags)).toEqual([
			{
				date: 'd1',
				rows: [
					{ tag: home, hours: 2.5 },
					{ tag: work, hours: 1.5 },
					{ tag: null, hours: 0.25 }
				],
				total: 3.75
			},
			{ date: 'd2', rows: [{ tag: work, hours: 1 }], total: 1 }
		]);
	});

	it('leaves out Track-off tags like Break, even on a task that also has a counted tag', () => {
		const tasks = [on('d', 'a', 1, ['b']), on('d', 'b', 2, ['w', 'b']), on('d', 'c', 1, ['h'])];
		expect(dayTagHours(tasks, ['d'], tags)).toEqual([
			{ date: 'd', rows: [{ tag: home, hours: 1 }], total: 1 }
		]);
	});

	it('counts the live timer on the task being timed', () => {
		const tasks = [on('d', 'run', 0, ['w'])];
		const timer = {
			taskId: 'run',
			plannedSecs: 0,
			elapsedSecs: 1800,
			isBreak: false,
			resumeTaskId: null
		} as Timer;
		expect(dayTagHours(tasks, ['d'], tags, timer)).toEqual([
			{ date: 'd', rows: [{ tag: work, hours: 0.5 }], total: 0.5 }
		]);
	});

	it('gives days with no tracked time no rows, keeping them in the given order', () => {
		const tasks = [on('d2', 'a', 0, ['w']), on('d3', 'b', 1)];
		expect(dayTagHours(tasks, ['d1', 'd2', 'd3'], tags)).toEqual([
			{ date: 'd1', rows: [], total: 0 },
			{ date: 'd2', rows: [], total: 0 },
			{ date: 'd3', rows: [{ tag: null, hours: 1 }], total: 1 }
		]);
	});
});
