import { describe, expect, it } from 'vitest';
import { mergeByTitle, spentSecs, sumHours, sumSecs, tagsOf } from '$lib/totals';
import type { Tag, Task, Timer } from '$lib/types';

const tag = (id: string, name: string, track = true): Tag => ({
	id,
	name,
	color: 'nord8',
	track
});
const task = (duration: number, tagIds: string[] = []) => ({ duration, tagIds }) as Task;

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
	const named = (title: string, duration: number, tagIds: string[] = []) =>
		({ title, duration, tagIds }) as Task;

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
		// 0:05 + 0:05 + 0:05 are each 0:00 rounded, together 0:15
		const tasks = [tracked('a', 300, 0), tracked('b', 300, 0), tracked('c', 300, 0)];
		expect(sumSecs(tasks, [])).toBe(900);
		expect(sumHours(tasks, [])).toBe(0.25);
	});

	it('counts the plan of the task being timed and of one never tracked', () => {
		const planned = {
			id: 'p',
			tracked: false,
			trackedSecs: 0,
			stretches: [],
			duration: 0.5,
			tagIds: []
		} as unknown as Task;
		const running = tracked('r', 1200, 0.5);
		expect(sumSecs([planned, running], [], 'r')).toBe(3600);
		expect(sumSecs([planned, running], [])).toBe(1800 + 1200);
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
