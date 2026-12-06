import { describe, expect, it } from 'vitest';
import { buildBlocks } from './timeline';
import {
	keyStop,
	movePreview,
	planEndPreview,
	rangePreview,
	resizePreview
} from './timelinePreview';
import { MINUTE } from './timelineRules';
import type { Tag, Task, Timer } from './types';

const at = (h: number, m = 0, s = 0, day = 9) => new Date(2026, 9, day, h, m, s).getTime();
const iso = (ms: number) => new Date(ms).toISOString();
const str = (a: number, b: number) => ({ start: iso(a), end: iso(b) });

const tags: Tag[] = [
	{ id: 'brk', name: 'Break', color: 'nord3', track: false },
	{ id: 'work', name: 'Work', color: 'nord10', track: true }
];
const task = (id: string, p: Partial<Task> = {}): Task => ({
	id,
	title: 'Task ' + id,
	date: '2026-10-09',
	duration: 0,
	status: 'in-progress',
	tagIds: ['work'],
	description: '',
	customProperties: [],
	completedAt: null,
	createdAt: '',
	updatedAt: '',
	tracked: true,
	trackedSecs: 0,
	stretches: [],
	...p
});
const timer = (taskId: string, elapsedSecs: number, isBreak = false): Timer => ({
	taskId,
	plannedSecs: 3600,
	elapsedSecs,
	isBreak,
	resumeTaskId: null
});

describe('resizePreview', () => {
	const two = () =>
		buildBlocks(
			[
				task('a', { trackedSecs: 1800, stretches: [str(at(9), at(9, 30))] }),
				task('b', { trackedSecs: 1800, stretches: [str(at(9, 30), at(10))] })
			],
			tags,
			null,
			at(12)
		);

	it('snaps to the minute and moves only the dragged edge into free time', () => {
		const blocks = buildBlocks(
			[task('a', { trackedSecs: 1800, stretches: [str(at(9), at(9, 30))] })],
			tags,
			null,
			at(12)
		);
		expect(resizePreview(blocks, 0, 'end', at(9, 40, 20), at(12))).toEqual({
			to: at(9, 40),
			pushed: null,
			removed: []
		});
		expect(resizePreview(blocks, 0, 'start', at(8, 52, 40), at(12))?.to).toBe(at(8, 53));
	});

	it('pushes the neighbour when growing into it, consuming it when passed', () => {
		const blocks = two();
		expect(resizePreview(blocks, 0, 'end', at(9, 40), at(12))).toEqual({
			to: at(9, 40),
			pushed: { index: 1, edge: 'start', at: at(9, 40) },
			removed: []
		});
		// Past the whole neighbour: it is consumed (and comes back when the drag goes back).
		expect(resizePreview(blocks, 0, 'end', at(11), at(12))).toEqual({
			to: at(11),
			pushed: null,
			removed: [1]
		});
		expect(resizePreview(blocks, 1, 'start', at(8), at(12))).toEqual({
			to: at(8),
			pushed: null,
			removed: [0]
		});
		// Inside its last minute it keeps a minute or is consumed, whichever is nearer.
		expect(resizePreview(blocks, 0, 'end', at(9, 59, 20), at(12))?.to).toBe(at(9, 59));
		expect(resizePreview(blocks, 0, 'end', at(9, 59, 40), at(12))?.removed).toEqual([1]);
	});

	it('lands where dragged when the end joins the running block of its own task over another block', () => {
		// a 9:00-9:20, b 9:20-9:30, a running again since 9:30 (at 10:00).
		const blocks = buildBlocks(
			[
				task('a', { trackedSecs: 1200, stretches: [str(at(9), at(9, 20))] }),
				task('b', { trackedSecs: 600, stretches: [str(at(9, 20), at(9, 30))] })
			],
			tags,
			timer('a', 1200 + 1800),
			at(10)
		);
		const p = resizePreview(blocks, 0, 'end', at(9, 40), at(10));
		// b is consumed and the dragged block joins the running one (drawn from 9:00); its edge is at 9:40,
		// not back at 9:20, so a release sends the edit instead of dropping it as unchanged.
		expect(p?.to).toBe(at(9, 40));
		expect(p?.removed.sort()).toEqual([0, 1]);
		expect(p?.pushed).toMatchObject({ index: 2, edge: 'start', at: at(9) });
	});

	it('keeps a minute, and stays out of the future', () => {
		const blocks = two();
		expect(resizePreview(blocks, 0, 'end', at(8), at(12))?.to).toBe(at(9, 1));
		expect(resizePreview(blocks, 1, 'start', at(11), at(12))?.to).toBe(at(9, 59));
		expect(resizePreview(blocks, 1, 'end', at(13), at(10, 20))?.to).toBe(at(10, 20));
	});

	it('cannot move the end of the running block, but its start', () => {
		const a = task('a', { trackedSecs: 1800, stretches: [str(at(9), at(9, 30))] });
		const r = task('r');
		const blocks = buildBlocks([a, r], tags, timer('r', 1800), at(10));
		expect(blocks[1].running).toBe(true);
		expect(resizePreview(blocks, 1, 'end', at(9, 50), at(10))).toBeNull();
		expect(resizePreview(blocks, 1, 'start', at(9, 20), at(10))).toEqual({
			to: at(9, 20),
			pushed: { index: 0, edge: 'end', at: at(9, 20), planEnd: null },
			removed: []
		});
		expect(resizePreview(blocks, 1, 'start', at(10), at(10))?.to).toBe(at(10) - MINUTE);
	});

	it('keeps the saved part of a merged running block', () => {
		const r = task('r', { trackedSecs: 900, stretches: [str(at(9, 30), at(9, 45))] });
		const blocks = buildBlocks([r], tags, { ...timer('r', 1800), continues: true }, at(10));
		expect(blocks[0]).toMatchObject({ running: true, start: at(9, 30), solidEnd: at(9, 45) });
		expect(resizePreview(blocks, 0, 'start', at(9, 55), at(10))?.to).toBe(at(9, 44));
	});

	it('stops a focused edge at the neighbour with the no-steal rule', () => {
		const blocks = buildBlocks(
			[
				task('f', { stretches: [str(at(9), at(9, 20)), str(at(10), at(10, 20))] }),
				task('x', { stretches: [str(at(8), at(9)), str(at(9, 20), at(9, 40))] })
			],
			tags,
			null,
			at(12)
		);
		const i = blocks.findIndex((b) => b.taskId === 'f');
		// 09:00–09:20 with x 09:20–09:40 after it: growing to 09:30 stops at 09:20 without stealing.
		expect(resizePreview(blocks, i, 'end', at(9, 30), at(12), false)).toEqual({
			to: at(9, 20),
			pushed: null,
			removed: []
		});
		expect(resizePreview(blocks, i, 'end', at(9, 30), at(12))?.pushed).not.toBeNull();
	});
});

describe('keyStop', () => {
	it('steps an edge a minute, or to a nearer neighbour edge', () => {
		const blocks = buildBlocks(
			[
				task('a', { trackedSecs: 660, stretches: [str(at(8, 13), at(8, 24))] }),
				task('b', { trackedSecs: 2280, stretches: [str(at(8, 52), at(9, 30))] })
			],
			tags,
			null,
			at(12)
		);
		const end = (dir: 1 | -1) => keyStop(blocks, 0, 'end', dir, at(12));
		expect(end(1)).toBe(at(8, 25));
		expect(end(-1)).toBe(at(8, 23));
		expect(keyStop(blocks, 1, 'start', -1, at(12))).toBe(at(8, 51));
		// An edge between two minutes goes to the whole minute first, and a neighbour's edge is a stop.
		const off = buildBlocks(
			[
				task('a', { trackedSecs: 630, stretches: [str(at(8, 13), at(8, 23, 30))] }),
				task('b', { trackedSecs: 2190, stretches: [str(at(8, 24, 30), at(9))] })
			],
			tags,
			null,
			at(12)
		);
		expect(keyStop(off, 0, 'end', 1, at(12))).toBe(at(8, 24));
		expect(keyStop(off, 0, 'end', -1, at(12))).toBe(at(8, 23));
		expect(keyStop(off, 1, 'start', -1, at(12))).toBe(at(8, 24));
		expect(keyStop(off, 1, 'start', 1, at(12))).toBe(at(8, 25));
	});
});

describe('movePreview', () => {
	it('previews a move inside the free space', () => {
		const blocks = buildBlocks(
			[
				task('a', { trackedSecs: 1200, stretches: [str(at(9), at(9, 20))] }),
				task('b', { trackedSecs: 1500, stretches: [str(at(9, 35), at(10))] })
			],
			tags,
			null,
			at(12)
		);
		const none = { removed: [], cut: [], taken: [] };
		expect(movePreview(blocks, 0, at(9, 13, 20), at(12))).toEqual({
			start: at(9, 13),
			end: at(9, 33),
			...none
		});
		// Without stealing it stops at the next block; with it, it trims that block.
		expect(movePreview(blocks, 0, at(9, 40), at(12), false)).toEqual({
			start: at(9, 15),
			end: at(9, 35),
			...none
		});
		expect(movePreview(blocks, 0, at(9, 40), at(12))).toEqual({
			start: at(9, 40),
			end: at(10),
			removed: [],
			cut: [{ index: 1, start: at(9, 35), end: at(9, 40), planEnd: null }],
			taken: [1]
		});
		expect(movePreview(blocks, 0, at(9, 30), at(12))).toEqual({
			start: at(9, 30),
			end: at(9, 50),
			removed: [],
			cut: [{ index: 1, start: at(9, 50), end: at(10) }],
			taken: [1]
		});
		// Covering it whole, it consumes it.
		expect(movePreview(blocks, 1, at(8, 55), at(12))).toEqual({
			start: at(8, 55),
			end: at(9, 20),
			removed: [0],
			cut: [],
			taken: [0]
		});
		expect(movePreview(blocks, 1, at(10), at(12))).toEqual({
			start: at(10),
			end: at(10, 25),
			...none
		});
		const r = buildBlocks([task('r')], tags, timer('r', 900), at(10));
		expect(movePreview(r, 0, at(9), at(10))).toBeNull();
	});
});

describe('planEndPreview', () => {
	it('a fully planned block keeps a minute', () => {
		const base = buildBlocks(
			[task('f', { stretches: [str(at(8), at(8, 10))] })],
			tags,
			null,
			at(12)
		);
		const f = [{ ...base[0], start: at(11), end: at(11), solidEnd: at(11), planEnd: at(12) }];
		expect(planEndPreview(f, 0, at(10))).toBe(at(11, 1));
	});
});

describe('rangePreview', () => {
	const base = buildBlocks([task('f', { stretches: [str(at(8), at(8, 10))] })], tags, null, at(12));
	const planned = { ...base[0], start: at(10), end: at(10), solidEnd: at(10), planEnd: at(11) };
	const next = { ...base[0], taskId: 'n', start: at(10, 30), end: at(11), solidEnd: at(11) };
	it('rounds to the minute and keeps a minute after the start', () => {
		expect(rangePreview([planned], 0, at(10, 20, 40), at(12))).toBe(at(10, 21));
		expect(rangePreview([planned], 0, at(9), at(12))).toBe(at(10, 1));
	});
	it('stops at now and at the next block (the plan when later)', () => {
		expect(rangePreview([planned], 0, at(13), at(10, 40))).toBe(at(10, 40));
		expect(rangePreview([planned, next], 0, at(11, 30), at(12))).toBe(at(11));
	});
	it('is null when there is no minute of room', () => {
		expect(rangePreview([planned], 0, at(10, 30), at(10, 0, 30))).toBeNull();
	});
});
