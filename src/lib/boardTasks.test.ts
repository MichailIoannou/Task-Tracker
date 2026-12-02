import { describe, expect, it } from 'vitest';
import { boardTasks, shownTogether, splitBreaks } from './boardTasks';
import type { Tag, Task, Timer } from './types';

const t = (id: string, date: string | null, status: Task['status'] = 'todo') =>
	({ id, date, status }) as Task;

describe('boardTasks', () => {
	const all = [
		t('a', '2026-10-11'),
		t('b', '2026-10-12'),
		t('c', null),
		t('d', null, 'in-progress'),
		t('e', null, 'done')
	];
	it('shows dated tasks of that day plus unfinished undated ones', () => {
		expect(boardTasks(all, '2026-10-11').map((x) => x.id)).toEqual(['a', 'c', 'd']);
	});
	it('carries undated tasks over to other days', () => {
		expect(boardTasks(all, '2026-10-12').map((x) => x.id)).toEqual(['b', 'c', 'd']);
		expect(boardTasks(all, '2026-01-01').map((x) => x.id)).toEqual(['c', 'd']);
	});
});

describe('shownTogether', () => {
	const tags = [
		{ id: 'brk', name: 'Break' },
		{ id: 'w', name: 'Work' }
	] as Tag[];
	const b = (id: string, date: string | null, tagIds = ['brk']) => ({ id, date, tagIds }) as Task;
	const all = [
		b('b1', '2026-10-12'),
		b('b2', '2026-10-12'),
		b('b3', '2026-10-13'),
		b('w1', '2026-10-12', ['w'])
	];
	it('gives a break every break of its day', () => {
		expect(shownTogether(all[0], all, tags).map((x) => x.id)).toEqual(['b1', 'b2']);
	});
	it('gives any other task only itself', () => {
		expect(shownTogether(all[3], all, tags).map((x) => x.id)).toEqual(['w1']);
		const undated = b('b4', null);
		expect(shownTogether(undated, [...all, undated], tags)).toEqual([undated]);
	});
});

describe('splitBreaks', () => {
	const tags: Tag[] = [{ id: 'brk', name: 'Break', color: 'nord11', track: false }];
	const task = (id: string, secs: number, brk = true) =>
		({
			id,
			date: '2026-10-11',
			status: 'done',
			tagIds: brk ? ['brk'] : [],
			trackedSecs: secs,
			stretches: []
		}) as unknown as Task;
	const all = [task('w', 900, false), task('b1', 600), task('b2', 300), task('b0', 0)];
	it('combines the breaks with time and drops those with none', () => {
		const s = splitBreaks(all, tags, null, true);
		expect(s.taken.map((x) => x.id).sort()).toEqual(['b1', 'b2']);
		expect(s.secs).toBe(900);
		expect(s.listed.map((x) => x.id)).toEqual(['w']);
	});
	it('keeps breaks as their own cards when not combining, still without the empty ones', () => {
		const s = splitBreaks(all, tags, null, false);
		expect(s.taken).toEqual([]);
		expect(s.listed.map((x) => x.id)).toEqual(['w', 'b1', 'b2']);
	});
	it('leaves a running break its own card', () => {
		const timer = { taskId: 'b0' } as Timer;
		const s = splitBreaks(all, tags, timer, true);
		expect(s.taken.map((x) => x.id).sort()).toEqual(['b1', 'b2']);
		expect(s.listed.map((x) => x.id)).toEqual(['w', 'b0']);
	});
});
