import { describe, expect, it } from 'vitest';
import {
	combine,
	commonTags,
	crossTagOps,
	defaultKeep,
	deleteOps,
	hideOps,
	mergeOps,
	moveOps,
	statusOps,
	tagOps,
	tagState,
	updateOps
} from './bulk';
import { crossDayTasks } from './crossDay';
import type { Tag, Task } from './types';

const tag = (id: string, name = id): Tag => ({ id, name, color: 'nord8', track: true });
const task = (
	id: string,
	title: string,
	date: string | null,
	trackedSecs = 0,
	tagIds: string[] = [],
	status: Task['status'] = 'todo'
): Task => ({ id, title, date, trackedSecs, tagIds, status }) as Task;

describe('card bulk steps', () => {
	const a = task('a', 'A', '2026-10-01', 0, ['w'], 'todo');
	const b = task('b', 'B', '2026-10-01', 0, [], 'done');

	it('update steps leave out the tasks already so', () => {
		expect(statusOps([a, b], 'done')).toEqual([{ op: 'update', task: { ...a, status: 'done' } }]);
		expect(updateOps([a, b], { date: '2026-10-02' })).toHaveLength(2);
		expect(updateOps([a, b], { date: '2026-10-01' })).toEqual([]);
	});

	it('tag steps put a tag on all or take it off all', () => {
		expect(tagState([a, b], 'w')).toBe('some');
		expect(tagState([a], 'w')).toBe('all');
		expect(tagState([b], 'w')).toBe('none');
		expect(tagOps([a, b], 'w', true)).toEqual([{ op: 'update', task: { ...b, tagIds: ['w'] } }]);
		expect(tagOps([a, b], 'w', false)).toEqual([{ op: 'update', task: { ...a, tagIds: [] } }]);
	});

	it('delete and move steps keep the given order', () => {
		expect(deleteOps(['b', 'a'])).toEqual([
			{ op: 'delete', id: 'b' },
			{ op: 'delete', id: 'a' }
		]);
		// A card is never moved before itself.
		expect(moveOps(['a', 'b'], 'b')).toEqual([{ op: 'move', id: 'a', beforeId: 'b' }]);
		expect(moveOps(['a'], null)).toEqual([{ op: 'move', id: 'a', beforeId: null }]);
	});
});

describe('several cross-day tasks', () => {
	const tags = [tag('w', 'Work'), tag('o', 'Ops')];
	const all = crossDayTasks(
		[
			task('1', 'Standup', '2026-10-07', 900, ['w']),
			task('2', 'Standup', '2026-10-06', 900, ['w', 'o']),
			task('3', 'Stadnup', '2026-10-06', 1800, ['w']),
			task('4', 'Daily standup', '2026-10-05', 300),
			task('5', 'Daily standup', null)
		],
		tags,
		['daily standup']
	);
	const [standup, stadnup, daily] = ['standup', 'stadnup', 'daily standup'].map((k) =>
		all.find((t) => t.key === k)!
	);

	it('combines their days, dates and time', () => {
		const c = combine([standup, stadnup, daily]);
		expect(c.days.map((d) => d.day.id)).toEqual(['5', '1', '2', '3', '4']);
		expect(c.days[3].task.key).toBe('stadnup');
		expect(c.dates).toEqual(['2026-10-05', '2026-10-06', '2026-10-07']);
		expect(c.shared).toBe(1);
		expect(c.trackedSecs).toBe(3900);
	});

	it('counts a tag as common when every task has it on every day', () => {
		expect(commonTags([standup, stadnup], tags)).toEqual([
			{ tag: tags[0], full: 2, any: 2 },
			{ tag: tags[1], full: 0, any: 1 }
		]);
		expect(commonTags([standup, daily], tags)[0]).toEqual({ tag: tags[0], full: 1, any: 1 });
	});

	it('hide, tag and merge steps name each task once and skip those already so', () => {
		expect(hideOps([standup, daily], true)).toEqual([
			{ op: 'hide', title: 'Standup', hidden: true }
		]);
		expect(hideOps([standup, daily], false)).toEqual([
			{ op: 'hide', title: 'Daily standup', hidden: false }
		]);
		expect(crossTagOps([standup, stadnup, daily], 'o', true).map((o) => o.op)).toHaveLength(3);
		expect(crossTagOps([standup, stadnup, daily], 'o', false)).toEqual([
			{ op: 'tag', title: 'Standup', tagId: 'o', on: false }
		]);
		expect(crossTagOps([standup, stadnup], 'w', true)).toEqual([]);
		expect(mergeOps(standup, [stadnup, standup, daily])).toEqual([
			{ op: 'merge', keepTitle: 'Standup', absorbedTitle: 'Stadnup' },
			{ op: 'merge', keepTitle: 'Standup', absorbedTitle: 'Daily standup' }
		]);
	});

	it('a merge keeps the name used on the most days by default', () => {
		expect(defaultKeep([stadnup, daily, standup]).key).toBe('standup');
	});
});
