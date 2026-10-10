import { describe, expect, it } from 'vitest';
import {
	blockLabel,
	boxOf,
	buildBlocks,
	handleWidth,
	layoutTimeline,
	mergeOthers,
	otherLabel,
	readingClock,
	MAX_PX_PER_MIN,
	MIN_SPAN_MINUTES,
	swapTarget,
	taskSpans
} from './timeline';
import { keyStop, movePreview, resizePreview } from './timelinePreview';
import { MINUTE, nextStop } from './timelineRules';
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

describe('buildBlocks', () => {
	it('makes a block per stretch, with a break between, sorted by start', () => {
		const a = task('a', {
			trackedSecs: 5400,
			stretches: [str(at(8), at(9)), str(at(9, 15), at(9, 45))]
		});
		const b = task('b', {
			title: 'Break',
			tagIds: ['brk'],
			trackedSecs: 900,
			stretches: [str(at(9), at(9, 15))]
		});
		const blocks = buildBlocks([a, b], tags, null, at(12));
		expect(blocks.map((x) => [x.taskId, x.start, x.end, x.isBreak])).toEqual([
			['a', at(8), at(9), false],
			['b', at(9), at(9, 15), true],
			['a', at(9, 15), at(9, 45), false]
		]);
		expect(blocks[0].colorClass).toContain('bg-nord10');
		expect(blocks[1].colorClass).toContain('bg-muted');
		expect(blocks.some((x) => x.running)).toBe(false);
	});

	it('uses a neutral colour for a task without tags', () => {
		const t = task('a', { tagIds: [], stretches: [str(at(8), at(9))] });
		expect(buildBlocks([t], tags, null, at(10))[0].colorClass).toContain('bg-primary');
	});

	it('derives the running stretch from the timer', () => {
		const a = task('a', { trackedSecs: 3600, stretches: [str(at(8), at(9))] });
		// 600 s into this session, the last saved stretch ended 30 minutes ago
		const blocks = buildBlocks([a], tags, timer('a', 4200), at(10));
		expect(blocks).toHaveLength(2);
		expect(blocks[1]).toMatchObject({ start: at(9, 50), end: at(10), running: true });
	});

	it('merges the running stretch into the last saved one within a second', () => {
		const a = task('a', { trackedSecs: 3600, stretches: [str(at(8), at(9))] });
		const blocks = buildBlocks([a], tags, timer('a', 3600 + 1800), at(9, 30, 0));
		// started at 09:00:00, the saved stretch ends 09:00:00
		expect(blocks).toHaveLength(1);
		expect(blocks[0]).toMatchObject({ start: at(8), end: at(9, 30), running: true });
		const near = buildBlocks([a], tags, timer('a', 3600 + 1799), at(9, 30, 0));
		expect(near).toHaveLength(1);
	});

	it('does not merge a running stretch that starts before the last saved one (as blocks() in Rust)', () => {
		const a = task('a', { trackedSecs: 1800, stretches: [str(at(9), at(9, 30))] });
		// elapsed - tracked = 3600 s: the open stretch began at 08:30, before the saved one
		const spans = taskSpans(a, timer('a', 1800 + 3600), at(9, 30));
		expect(spans).toHaveLength(2);
		expect(spans[0]).toMatchObject({ start: at(9), end: at(9, 30), running: false });
		expect(spans[1]).toMatchObject({ start: at(8, 30), end: at(9, 30), running: true });
	});

	it('shows a running task with no saved stretch, and a running break', () => {
		const a = task('a', { trackedSecs: 0 });
		expect(buildBlocks([a], tags, timer('a', 300), at(10))[0]).toMatchObject({
			start: at(9, 55),
			running: true
		});
		const b = task('b', { tagIds: ['brk'] });
		expect(buildBlocks([b], tags, timer('b', 60, true), at(10))[0].isBreak).toBe(true);
	});

	it('clips a stretch crossing midnight to today and drops other days', () => {
		const a = task('a', {
			stretches: [str(at(23, 0, 0, 8), at(0, 30)), str(at(10, 0, 0, 8), at(11, 0, 0, 8))]
		});
		const blocks = buildBlocks([a], tags, null, at(8));
		expect(blocks).toHaveLength(1);
		expect(blocks[0]).toMatchObject({ start: at(0), end: at(0, 30) });
	});

	it('labels a block', () => {
		const [b] = buildBlocks(
			[task('a', { stretches: [str(at(8, 5), at(9, 20))] })],
			tags,
			null,
			at(12)
		);
		expect(blockLabel(b)).toBe('Task a · 08:05–09:20 · 1h 15m');
	});
});

describe('the running block and the now line', () => {
	const edgeAndLine = (tasks: Task[], t: Timer, now: number, readAt: number) => {
		const b = buildBlocks(tasks, tags, t, now, readAt);
		const l = layoutTimeline(b, 1000, now);
		const run = l.blocks.find((x) => x.running)!;
		return { right: run.left + run.width, line: l.nowLeft, width: run.width };
	};

	it('end on the same pixel right after a start on an empty day and after a break', () => {
		const start = at(10, 7, 23);
		// Empty day: a late first start back-dates by the odd minutes; just started: no time at all
		for (const elapsed of [0, 5, 443]) {
			const r = edgeAndLine([task('a')], timer('a', elapsed), start + 4000, start);
			expect(r.right).toBeCloseTo(r.line!, 6);
		}
		// After a break: the break's stretch ends at the start, the new task has not run yet
		const brk = task('b', { stretches: [str(at(9, 50), start)] });
		const r = edgeAndLine([brk, task('a')], timer('a', 0), start + 4000, start);
		expect(r.right).toBeCloseTo(r.line!, 6);
	});
});

describe('layoutTimeline', () => {
	const blocks = (...spans: [number, number][]) =>
		buildBlocks([task('a', { stretches: spans.map(([s, e]) => str(s, e)) })], tags, null, at(23));

	it('is empty without blocks', () => {
		expect(layoutTimeline([], 800, at(10))).toMatchObject({ origin: null, blocks: [], ticks: [] });
	});

	it('floors the start to the quarter hour and shows at least 2.5 hours at fit', () => {
		const l = layoutTimeline(blocks([at(8, 7), at(8, 37)]), 1500, at(9, 0));
		expect(MIN_SPAN_MINUTES).toBe(150);
		expect(l.origin).toBe(at(8));
		expect(l.pxPerMin).toBe(10); // 1500 px / 150 min, though only 60 min have passed
		expect(l.fitPxPerMin).toBe(10);
		expect(l.contentWidth).toBe(1500);
		expect(l.blocks[0].left).toBe(70);
		expect(l.blocks[0].width).toBe(300);
		expect(l.nowLeft).toBe(600);
		// ticks continue into the empty future up to the right edge
		expect(l.ticks.at(-1)!.left).toBeGreaterThan(1300);
	});

	it('starts at the first block, or at its previewed earlier start (not before midnight)', () => {
		const bl = blocks([at(8, 7), at(8, 37)]);
		expect(layoutTimeline(bl, 1500, at(9, 0)).origin).toBe(at(8, 0));
		// a later preview changes nothing
		expect(layoutTimeline(bl, 1500, at(9, 0), 1, true, at(8, 20)).origin).toBe(at(8, 0));
		const l = layoutTimeline(bl, 1500, at(9, 0), 1, true, at(7, 12));
		expect(l.origin).toBe(at(7, 0));
		expect(l.blocks[0].left).toBeCloseTo(67 * l.pxPerMin);
		const early = layoutTimeline(blocks([at(0, 10), at(0, 40)]), 1500, at(9, 0), 1, true, at(-1));
		expect(early.origin).toBe(at(0));
	});

	it('fills the width exactly from 2.5 hours on, and shrinks after that', () => {
		expect(layoutTimeline(blocks([at(8), at(9)]), 600, at(10, 30)).pxPerMin).toBe(4);
		const l = layoutTimeline(blocks([at(8), at(9)]), 600, at(12));
		expect(l.pxPerMin).toBeCloseTo(600 / 240);
		expect(l.nowLeft).toBeCloseTo(600);
		expect(l.blocks[0].width).toBeCloseTo(60 * 2.5);
		expect(l.contentWidth).toBe(600);
	});

	it('spans to a block that ends after now', () => {
		const l = layoutTimeline(blocks([at(8), at(14)]), 600, at(9));
		expect(l.pxPerMin).toBeCloseTo(600 / 360);
	});

	it('zooms the scale and widens the content', () => {
		const fit = layoutTimeline(blocks([at(8), at(9)]), 600, at(12));
		const l = layoutTimeline(blocks([at(8), at(9)]), 600, at(12), 2);
		expect(l.zoom).toBe(2);
		expect(l.pxPerMin).toBeCloseTo(fit.pxPerMin * 2);
		expect(l.contentWidth).toBeCloseTo(1200);
		expect(l.nowLeft).toBeCloseTo(1200);
		// early in the day the content only widens once the span outgrows the viewport
		const early = layoutTimeline(blocks([at(8), at(9)]), 600, at(9), 2);
		expect(early.contentWidth).toBe(600);
		expect(layoutTimeline(blocks([at(8), at(9)]), 600, at(9), 3).contentWidth).toBeCloseTo(
			(60 * 600 * 3) / 150
		);
	});

	it('never zooms out past fit or in past the maximum', () => {
		const b = blocks([at(8), at(9)]);
		expect(layoutTimeline(b, 600, at(12), 0.3).zoom).toBe(1);
		expect(layoutTimeline(b, 600, at(12), NaN).zoom).toBe(1);
		const l = layoutTimeline(b, 600, at(12), 1000);
		expect(l.pxPerMin).toBeCloseTo(MAX_PX_PER_MIN);
		expect(l.zoom).toBeCloseTo(l.maxZoom);
		expect(l.contentWidth).toBeCloseTo(240 * MAX_PX_PER_MIN);
	});

	it('has finer ticks while there is room, hour ticks only when crowded', () => {
		const wide = layoutTimeline(blocks([at(8, 10), at(9, 40)]), 1500, at(10));
		// 10 px/min: a labelled tick every 5 minutes
		expect(wide.ticks.slice(0, 4).map((t) => t.label)).toEqual([
			'08:00',
			'08:05',
			'08:10',
			'08:15'
		]);
		expect(wide.ticks.map((t) => t.major).slice(0, 3)).toEqual([true, false, false]);
		expect(wide.ticks[1].left).toBe(50);
		const mid = layoutTimeline(blocks([at(8, 10), at(9, 40)]), 1000, at(10));
		// 6.67 px/min: every 15 minutes
		expect(mid.ticks.slice(0, 5).map((t) => t.label)).toEqual([
			'08:00',
			'08:15',
			'08:30',
			'08:45',
			'09:00'
		]);
		const half = layoutTimeline(blocks([at(8), at(9)]), 600, at(12), 1.5); // 3.75 px/min
		expect(half.ticks.slice(0, 3).map((t) => t.label)).toEqual(['08:00', '08:15', '08:30']);
		const tight = layoutTimeline(blocks([at(8), at(9)]), 600, at(16));
		expect(tight.ticks.every((t) => t.major)).toBe(true);
		const labelled = tight.ticks.filter((t) => t.label);
		expect(labelled.length).toBeGreaterThan(2);
		for (let i = 1; i < labelled.length; i++) {
			expect(labelled[i].left - labelled[i - 1].left).toBeGreaterThanOrEqual(48);
		}
	});
});

describe('the open block and the now line', () => {
	const saved = task('a', { trackedSecs: 3600, stretches: [str(at(8), at(9))] });

	it('ends the running block exactly on the now line, however small the block', () => {
		// 1 s, 10 min and 1 h into the open stretch; at 1 s the block is under the 3 px minimum
		for (const elapsed of [1, 600, 3600]) {
			const now = at(10, 0, 30);
			const blocks = buildBlocks([saved, task('r')], tags, timer('r', elapsed), now);
			const l = layoutTimeline(blocks, 1000, now);
			const run = l.blocks.find((b) => b.running)!;
			expect(l.nowLeft).not.toBeNull();
			expect(run.left + run.width).toBeCloseTo(l.nowLeft!, 9);
		}
	});

	it('grows a tiny running block leftwards to its minimum width', () => {
		const now = at(10, 0, 30);
		const blocks = buildBlocks([task('r')], tags, timer('r', 1), now);
		const l = layoutTimeline(blocks, 1000, now);
		const run = l.blocks[0];
		expect(run.width).toBeCloseTo(3, 9);
		expect(run.left + run.width).toBeCloseTo(l.nowLeft!, 9);
	});

	it('keeps the open block start put while only now advances', () => {
		const a = task('a', { trackedSecs: 600 });
		const t = timer('a', 1500); // 900 s since the reading that began the open stretch
		const readAt = at(10);
		const first = buildBlocks([a], tags, t, at(10, 5), readAt)[0];
		const later = buildBlocks([a], tags, t, at(10, 9, 30), readAt)[0];
		expect(first.start).toBe(at(9, 45));
		expect(later.start).toBe(first.start);
		expect(later.end).toBe(at(10, 9, 30));
	});

	it('anchors the open start to the timer reading that last changed', () => {
		const clock = readingClock();
		expect(clock(timer('a', 100), at(10))).toBe(at(10));
		// the same reading seen by a later render keeps its time
		expect(clock(timer('a', 100), at(10) + 700)).toBe(at(10));
		// a new elapsed time is a new reading
		expect(clock(timer('a', 101), at(10, 0, 1))).toBe(at(10, 0, 1));
		expect(clock(null, at(11))).toBe(at(11));
	});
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

	it('snaps to the 5 minutes and moves only the dragged edge into free time', () => {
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
		expect(resizePreview(blocks, 0, 'start', at(8, 52, 40), at(12))?.to).toBe(at(8, 55));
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
			pushed: { index: 0, edge: 'end', at: at(9, 20) },
			removed: []
		});
		expect(resizePreview(blocks, 1, 'start', at(10), at(10))?.to).toBe(at(10) - MINUTE);
	});

	it('keeps the saved part of a merged running block', () => {
		const r = task('r', { trackedSecs: 900, stretches: [str(at(9, 30), at(9, 45))] });
		const blocks = buildBlocks([r], tags, timer('r', 1800), at(10));
		expect(blocks[0]).toMatchObject({ running: true, start: at(9, 30), solidEnd: at(9, 45) });
		expect(resizePreview(blocks, 0, 'start', at(9, 55), at(10))?.to).toBe(at(9, 44));
	});
});

describe('timeline helpers', () => {
	it('steps an edge to the next and previous stop, Shift jumping 15 minutes', () => {
		const blocks = buildBlocks(
			[
				task('a', { trackedSecs: 660, stretches: [str(at(8, 13), at(8, 24))] }),
				task('b', { trackedSecs: 2280, stretches: [str(at(8, 52), at(9, 30))] })
			],
			tags,
			null,
			at(12)
		);
		const end = (dir: 1 | -1, shift = false) => keyStop(blocks, 0, 'end', dir, shift, at(12));
		expect(end(1)).toBe(at(8, 25));
		expect(end(-1)).toBe(at(8, 20));
		expect(end(1, true)).toBe(at(8, 40));
		// 8:50, then the neighbour's start, then 5-minute stops beyond it, ending a minute short of its end.
		expect(nextStop(blocks, blocks[0], 'end', 1, at(12))).toBe(at(8, 25));
		let t = at(8, 50);
		const walk = [];
		for (let k = 0; k < 3; k++) {
			t = nextStop([{ ...blocks[0], end: t }, blocks[1]], blocks[0], 'end', 1, at(12)) ?? -1;
			walk.push(t);
		}
		expect(walk).toEqual([at(8, 52), at(8, 55), at(9)]);
		expect(
			nextStop([{ ...blocks[0], end: at(9, 25) }, blocks[1]], blocks[0], 'end', 1, at(12))
		).toBe(at(9, 29));
		// The last minute of the neighbour holds no stop, but its far edge does: the edge may pass it.
		const next = (from: number) =>
			nextStop([{ ...blocks[0], end: from }, blocks[1]], blocks[0], 'end', 1, at(12));
		expect(next(at(9, 29))).toBe(at(9, 30));
		expect(next(at(9, 30))).toBe(at(9, 35));
		// the inner floor is the last stop on that side
		expect(
			nextStop([{ ...blocks[0], end: at(8, 14) }, blocks[1]], blocks[0], 'end', -1, at(12))
		).toBeNull();
		expect(
			nextStop([{ ...blocks[0], end: at(8, 15) }, blocks[1]], blocks[0], 'end', -1, at(12))
		).toBe(at(8, 14));
		expect(keyStop(blocks, 1, 'start', -1, false, at(12))).toBe(at(8, 50));
	});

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
		expect(movePreview(blocks, 0, at(9, 13), at(12))).toEqual({ start: at(9, 15), end: at(9, 35) });
		expect(movePreview(blocks, 1, at(10), at(12))).toEqual({ start: at(10), end: at(10, 25) });
		const r = buildBlocks([task('r')], tags, timer('r', 900), at(10));
		expect(movePreview(r, 0, at(9), at(10))).toBeNull();
	});

	it('places an interval on the strip', () => {
		expect(boxOf({ origin: at(9), pxPerMin: 4 }, at(9, 10), at(9, 20))).toEqual({
			left: 40,
			width: 40
		});
	});

	it('shrinks the handles on narrow blocks and drops them on tiny ones', () => {
		expect(handleWidth(60)).toBe(6);
		expect(handleWidth(14)).toBe(6);
		expect(handleWidth(10)).toBe(3);
		expect(handleWidth(5)).toBe(0);
	});

	it('finds the block to swap with, never the running one or itself', () => {
		const placed = layoutTimeline(
			buildBlocks(
				[
					task('a', { trackedSecs: 900, stretches: [str(at(9), at(9, 15))] }),
					task('b', { trackedSecs: 900, stretches: [str(at(9, 15), at(9, 30))] }),
					task('r')
				],
				tags,
				timer('r', 900),
				at(9, 45)
			),
			1000,
			at(9, 45)
		).blocks;
		const mid = (i: number) => placed[i].left + placed[i].width / 2;
		expect(swapTarget(placed, mid(1), 0)).toBe(1);
		expect(swapTarget(placed, mid(0), 0)).toBeNull();
		expect(swapTarget(placed, mid(2), 0)).toBeNull();
	});
});

describe('a given day', () => {
	const stretches = [
		str(at(8, 0, 0, 8), at(9, 0, 0, 8)),
		str(at(23, 30, 0, 8), at(0, 30, 0, 9)),
		str(at(8), at(9))
	];

	it('clips the stretches to that day', () => {
		const a = task('a', { stretches });
		const yesterday = buildBlocks([a], tags, null, at(12), at(12), at(15, 0, 0, 8));
		expect(yesterday.map((b) => [b.start, b.end])).toEqual([
			[at(8, 0, 0, 8), at(9, 0, 0, 8)],
			[at(23, 30, 0, 8), at(0, 0, 0, 9)]
		]);
		const today = buildBlocks([a], tags, null, at(12));
		expect(today.map((b) => [b.start, b.end])).toEqual([
			[at(0, 0, 0, 9), at(0, 30, 0, 9)],
			[at(8), at(9)]
		]);
	});

	it('has the running block only on today', () => {
		const a = task('a', { trackedSecs: 3600, stretches: [str(at(8), at(9))] });
		const t = timer('a', 3600 + 600);
		expect(buildBlocks([a], tags, t, at(10)).some((b) => b.running)).toBe(true);
		expect(buildBlocks([a], tags, t, at(10), at(10), at(10, 0, 0, 8))).toEqual([]);
		const other = layoutTimeline(buildBlocks([a], tags, null, at(12)), 600, at(12), 1, false);
		expect(other.nowLeft).toBeNull();
	});
});

describe('mergeOthers', () => {
	const blocks = buildBlocks(
		[
			task('f', { stretches: [str(at(9), at(9, 20)), str(at(10), at(10, 20))] }),
			task('x', { stretches: [str(at(8), at(9)), str(at(9, 20), at(9, 40))] }),
			task('y', { stretches: [str(at(9, 40), at(9, 50)), str(at(10, 30), at(11))] })
		],
		tags,
		null,
		at(12)
	);

	it('keeps the focused blocks and merges touching other blocks into untitled grey ones', () => {
		const out = mergeOthers(blocks, 'f');
		expect(out.map((b) => [b.taskId, b.start, b.end, !!b.other])).toEqual([
			['', at(8), at(9), true],
			['f', at(9), at(9, 20), false],
			['', at(9, 20), at(9, 50), true],
			['f', at(10), at(10, 20), false],
			['', at(10, 30), at(11), true]
		]);
		expect(out[0].title).toBe('Other tracked time');
		expect(out[0].colorClass).not.toBe(out[1].colorClass);
		expect(otherLabel(out[2])).toBe('Other tracked time 09:20–09:50');
	});

	it('does not merge across a gap of more than a second, and merges within it', () => {
		const t = (gap: number) =>
			mergeOthers(
				buildBlocks(
					[
						task('x', { stretches: [str(at(8), at(9))] }),
						task('y', { stretches: [str(at(9, 0, gap), at(10))] })
					],
					tags,
					null,
					at(12)
				),
				'f'
			);
		expect(t(1)).toHaveLength(1);
		expect(t(2)).toHaveLength(2);
	});

	it('stops a focused edge at the neighbour with the no-steal rule', () => {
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

describe('segments after a carried-over short stretch', () => {
	const sum = (spans: { start: number; end: number }[]) =>
		spans.reduce((n, s) => n + (s.end - s.start), 0) / 1000;

	it('A keeps no segment from the short visit; B segments add up to its elapsed time', () => {
		const now = at(10, 5);
		// A was visited for 30 s, then B started: B's timer carries the 30 s.
		const a = task('a', { tracked: false, trackedSecs: 0 });
		const b = task('b', { tracked: false, trackedSecs: 0 });
		const t = timer('b', 30 + 120);
		expect(taskSpans(a, t, now)).toEqual([]);
		const spans = taskSpans(b, t, now);
		expect(spans).toHaveLength(1);
		expect(sum(spans)).toBe(150);
		expect(spans[0].start).toBe(now - 150_000);
		expect(buildBlocks([a, b], tags, t, now).map((x) => x.taskId)).toEqual(['b']);
	});

	it('B continuing a saved stretch counts tracked time once: saved plus the open part', () => {
		const now = at(9, 32, 30);
		const saved = str(at(9, 0), at(9, 30));
		// B had 30 min saved; the carried 30 s started right where it ended, then 2 min more.
		const b = task('b', { trackedSecs: 1800, stretches: [saved] });
		const spans = taskSpans(b, timer('b', 1800 + 150), now);
		expect(spans).toHaveLength(1);
		expect(sum(spans)).toBe(1800 + 150);
	});

	it('after B is paused the saved stretch equals its tracked time', () => {
		const b = task('b', { trackedSecs: 150, stretches: [str(at(10, 0), at(10, 2, 30))] });
		expect(sum(taskSpans(b, null, at(10, 6)))).toBe(b.trackedSecs);
	});
});
