import { describe, expect, it } from 'vitest';
import {
	blockGradient,
	blockClass,
	blockLabel,
	breakDotLabel,
	isBreakDot,
	boxOf,
	buildBlocks,
	handleTime,
	handleWidth,
	layoutTimeline,
	mergeOthers,
	otherLabel,
	readingClock,
	MAX_PX_PER_MIN,
	MIN_SPAN_MINUTES,
	pxOf,
	taskSpans,
	timeOf
} from './timeline';
import { continuesStretch, MINUTE } from './timelineRules';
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
	resumeTaskId: null,
	// The open block continues the saved stretch it touches (as `blocks::continues` decides at start).
	continues: true
});

describe('blockGradient', () => {
	it('has none without a colour', () => {
		expect(blockGradient()).toBeUndefined();
		expect(blockGradient([])).toBeUndefined();
	});

	it('blends one colour from a slightly darker to a slightly lighter version of itself', () => {
		expect(blockGradient(['nord8'])).toBe(
			'linear-gradient(to right, color-mix(in oklab, var(--color-nord8) calc(100% - var(--one-tag-dark)), black), color-mix(in oklab, var(--color-nord8) calc(100% - var(--one-tag-light)), white))'
		);
		// Only its own colour: no other tag's variable is in it.
		expect(blockGradient(['nord8'])!.match(/--color-nord\d+/g)).toEqual([
			'--color-nord8',
			'--color-nord8'
		]);
	});

	it('leaves one unknown colour to the plain neutral class', () => {
		expect(blockGradient(['nope'])).toBeUndefined();
	});

	it('blends two or more colours as they are, neutral for an unknown one', () => {
		expect(blockGradient(['nord8', 'nord11'])).toBe(
			'linear-gradient(to right, var(--color-nord8), var(--color-nord11))'
		);
		expect(blockGradient(['nord8', 'nope', 'nord14'])).toBe(
			'linear-gradient(to right, var(--color-nord8), var(--color-nord3), var(--color-nord14))'
		);
	});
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
		expect(buildBlocks([t], tags, null, at(10))[0].colorClass).toContain('bg-nord3');
	});

	it('carries the tag colours of a tagged task only', () => {
		const both: Tag[] = [...tags, { id: 'home', name: 'Home', color: 'nord14', track: true }];
		const s = { stretches: [str(at(8), at(9))] };
		const colors = (p: Partial<Task>) =>
			buildBlocks([task('a', { ...s, ...p })], both, null, at(10))[0].tagColors;
		expect(colors({})).toEqual(['nord10']);
		expect(colors({ tagIds: ['work', 'home'] })).toEqual(['nord10', 'nord14']);
		expect(colors({ tagIds: [] })).toBeUndefined();
		expect(colors({ tagIds: ['brk'] })).toBeUndefined();
	});

	it('derives the running stretch from the timer', () => {
		const a = task('a', { trackedSecs: 3600, stretches: [str(at(8), at(9))] });
		// 600 s into this session, the last saved stretch ended 30 minutes ago
		const blocks = buildBlocks([a], tags, { ...timer('a', 4200), continues: false }, at(10));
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

	it('keeps a restart within a second of the stretch end joined at every reading (as blocks() in Rust)', () => {
		const end = at(11, 41, 50) + 623;
		const a = task('a', { trackedSecs: 600, stretches: [str(end - 600_000, end)] });
		const restart = end + 859;
		const t = { ...timer('a', 600), continues: continuesStretch(a, restart) };
		expect(t.continues).toBe(true);
		// Read later with the whole-second elapsed time behind by 0 to 2 s: the computed start wobbles
		// on both sides of `end + TOUCH_GAP_MS`, the block does not.
		for (const n of [5, 60, 300])
			for (const [frac, behind] of [
				[0, 0],
				[300, 1],
				[999, 0],
				[500, 2]
			]) {
				const readAt = restart + n * 1000 + frac;
				const spans = taskSpans(a, { ...t, elapsedSecs: 600 + n - behind }, readAt, readAt);
				expect(spans).toHaveLength(1);
				expect(spans[0]).toMatchObject({ start: end - 600_000, running: true });
			}
		// A restart 1.7 s later is two blocks at every reading, however close the computed start comes.
		const later = { ...timer('a', 600), continues: continuesStretch(a, end + 1700) };
		expect(later.continues).toBe(false);
		for (const behind of [0, 1, 2])
			expect(taskSpans(a, { ...later, elapsedSecs: 660 - behind }, end + 61_700)).toHaveLength(2);
	});

	it('does not merge a running stretch that starts before the last saved one (as blocks() in Rust)', () => {
		const a = task('a', { trackedSecs: 1800, stretches: [str(at(9), at(9, 30))] });
		// elapsed - tracked = 3600 s: the open stretch began at 08:30, before the saved one
		const spans = taskSpans(a, timer('a', 1800 + 3600), at(9, 30));
		expect(spans).toHaveLength(2);
		expect(spans[0]).toMatchObject({ start: at(9), end: at(9, 30), running: false });
		expect(spans[1]).toMatchObject({ start: at(8, 30), end: at(9, 30), running: true });
	});

	it('starts a stretch that began within a second before midnight at midnight (as day_snapped in Rust)', () => {
		// The task continued after the midnight roll-over: the timer counts whole seconds.
		const a = task('a', {
			trackedSecs: 1800,
			stretches: [str(at(0, 0, 0, 10) - 145, at(0, 30, 0, 10))]
		});
		const day = buildBlocks([a], tags, null, at(1, 0, 0, 10));
		expect(day).toHaveLength(1);
		expect(day[0]).toMatchObject({ start: at(0, 0, 0, 10), end: at(0, 30, 0, 10) });
		expect(day[0].continued).toBeUndefined();
		expect(buildBlocks([a], tags, null, at(1, 0, 0, 10), undefined, at(12))).toEqual([]);
		// One ending before midnight stays where it is.
		const b = task('b', { stretches: [str(at(0, 0, 0, 10) - 900, at(0, 0, 0, 10) - 100)] });
		expect(taskSpans(b, null, at(1, 0, 0, 10))[0].start).toBe(at(0, 0, 0, 10) - 900);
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

describe('layoutTimeline', () => {
	const blocks = (...spans: [number, number][]) =>
		buildBlocks([task('a', { stretches: spans.map(([s, e]) => str(s, e)) })], tags, null, at(23));

	it('is empty without blocks, with an origin for a drop when shown as today', () => {
		expect(layoutTimeline([], 800, at(10))).toMatchObject({
			origin: at(7, 30),
			blocks: [],
			ticks: []
		});
		expect(layoutTimeline([], 800, at(10), 1, false)).toMatchObject({ origin: null, blocks: [] });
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

	it('starts at the first block, or earlier at the start of its range (not before midnight)', () => {
		const bl = blocks([at(8, 7), at(8, 37)]);
		expect(layoutTimeline(bl, 1500, at(9, 0)).origin).toBe(at(8, 0));
		// a later start changes nothing
		expect(layoutTimeline(bl, 1500, at(9, 0), 1, true, { start: at(8, 20) }).origin).toBe(at(8, 0));
		const l = layoutTimeline(bl, 1500, at(9, 0), 1, true, { start: at(7, 12) });
		expect(l.origin).toBe(at(7, 0));
		expect(l.blocks[0].left).toBeCloseTo(67 * l.pxPerMin);
		const early = layoutTimeline(blocks([at(0, 10), at(0, 40)]), 1500, at(9, 0), 1, true, {
			start: at(-1)
		});
		expect(early.origin).toBe(at(0));
	});

	it('reaches the end of its range (not past the day), never less than the blocks and now', () => {
		const bl = blocks([at(8), at(9)]);
		// 08:00 to 12:00 fills the width; a range ending earlier changes nothing
		expect(layoutTimeline(bl, 600, at(12), 1, true, { end: at(11) }).pxPerMin).toBe(2.5);
		const l = layoutTimeline(bl, 600, at(12), 1, true, { end: at(13) });
		expect(l.pxPerMin).toBe(2);
		expect(l.contentWidth).toBe(600);
		// a past day: the strip ends at the last block, or at the range's end, cut at the next midnight
		const past = layoutTimeline(bl, 600, at(12), 1, false, { end: at(30) });
		expect(past.pxPerMin).toBe(600 / (16 * 60));
		// zoomed in, the content grows with the range
		const zoomed = layoutTimeline(bl, 600, at(12), 2, true, { end: at(13) });
		expect(zoomed.contentWidth).toBe(1200);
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

	it('keeps the open block start put when a tick arrives a little early or late', () => {
		const clock = readingClock();
		const a = task('a', { trackedSecs: 600 });
		const start = (elapsed: number, now: number) =>
			buildBlocks([a], tags, timer('a', elapsed), now, clock(timer('a', elapsed), now))[0].start;
		const first = start(1500, at(10));
		expect(first).toBe(at(9, 45));
		// the next ticks arrive 7 ms late and 4 ms early: the same session, the same start
		expect(start(1501, at(10, 0, 1) + 7)).toBe(first);
		expect(start(1502, at(10, 0, 2) - 4)).toBe(first);
		// the elapsed time was edited (the start dragged 5 minutes earlier): a new anchor
		expect(start(1803, at(10, 0, 3) + 5)).toBe(at(9, 40) + 5);
		// resumed after a pause: the reading no longer follows the last one on the clock
		expect(clock(timer('a', 1804), at(10, 30))).toBe(at(10, 30));
	});
});

describe('timeline helpers', () => {
	it('places an interval on the strip', () => {
		expect(boxOf({ origin: at(9), pxPerMin: 4 }, at(9, 10), at(9, 20))).toEqual({
			left: 40,
			width: 40
		});
	});

	it('finds where a handle of a block sits', () => {
		const b = { taskId: 'a', start: 10, end: 20, planEnd: 30 };
		expect(handleTime(b, 'start', 'edge')).toBe(10);
		expect(handleTime(b, 'end', 'edge')).toBe(20);
		expect(handleTime(b, 'end', 'plan')).toBe(30);
		expect(handleTime({ start: 10, end: 20 }, 'end', 'plan')).toBe(20);
	});

	it('shrinks the handles on narrow blocks and drops them on tiny ones', () => {
		expect(handleWidth(60)).toBe(6);
		expect(handleWidth(14)).toBe(6);
		expect(handleWidth(10)).toBe(3);
		expect(handleWidth(5)).toBe(0);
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
		const out = mergeOthers(blocks, ['f']);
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
				['f']
			);
		expect(t(1)).toHaveLength(1);
		expect(t(2)).toHaveLength(2);
	});

	it("keeps another task's planned part as its own muted block", () => {
		const base = buildBlocks(
			[task('z', { stretches: [str(at(8), at(8, 10))] })],
			tags,
			null,
			at(12)
		)[0];
		const planned = (id: string, start: number, end: number, planEnd?: number) => ({
			...base,
			taskId: id,
			title: id,
			start,
			end,
			solidEnd: end,
			...(planEnd ? { planEnd } : {})
		});
		const out = mergeOthers(
			[
				planned('x', at(9), at(9, 30)),
				planned('y', at(10), at(10), at(11)),
				planned('f', at(12), at(12, 30))
			],
			['f']
		);
		expect(out.map((b) => [b.other, b.start, b.end, b.planEnd])).toEqual([
			[true, at(9), at(9, 30), undefined],
			[true, at(10), at(10), at(11)],
			[undefined, at(12), at(12, 30), undefined]
		]);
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

describe('planned time', () => {
	const planned = (s: number, e: number, p: number) => ({ ...str(s, e), planEnd: iso(p) });

	it('carries the planned end; a fully planned stretch is a block with no tracked part', () => {
		const a = task('a', {
			stretches: [planned(at(8), at(9), at(10)), planned(at(14), at(14), at(15))]
		});
		const blocks = buildBlocks([a], tags, null, at(12));
		expect(blocks.map((b) => [b.start, b.end, b.planEnd])).toEqual([
			[at(8), at(9), at(10)],
			[at(14), at(14), at(15)]
		]);
	});

	it('drops a planned end that does not reach past the end, and clips it to the day', () => {
		const a = task('a', { stretches: [planned(at(8), at(9), at(9))] });
		expect(buildBlocks([a], tags, null, at(12))[0].planEnd).toBeUndefined();
		const b = task('b', { stretches: [planned(at(23), at(23, 30), at(1, 0, 0, 10))] });
		expect(buildBlocks([b], tags, null, at(12))[0].planEnd).toBe(new Date(2026, 9, 10).getTime());
	});

	it('labels the planned part', () => {
		const a = task('a', {
			stretches: [planned(at(8), at(9), at(10)), planned(at(14), at(14), at(15))]
		});
		const [x, y] = buildBlocks([a], tags, null, at(12));
		expect(blockLabel(x)).toBe('Task a · 08:00–09:00 · 1h · planned until 10:00');
		expect(blockLabel(y)).toBe('Task a · 14:00–15:00 · 1h · planned');
	});

	it('lays out the planned part after the tracked one, filled only up to now, and extends the strip', () => {
		const a = task('a', {
			stretches: [planned(at(8), at(9), at(10)), planned(at(14), at(14), at(15))]
		});
		const lay = layoutTimeline(buildBlocks([a], tags, null, at(9, 30)), 1000, at(9, 30));
		const [x, y] = lay.blocks;
		const px = lay.pxPerMin;
		expect(x.width).toBeCloseTo(60 * px);
		expect(x.planWidth).toBeCloseTo(60 * px);
		expect(x.planFill).toBeCloseTo(30 * px);
		expect(y.width).toBe(0);
		expect(y.planWidth).toBeCloseTo(60 * px);
		expect(y.planFill).toBe(0);
		// 08:00 to 15:00 fills the strip (the day is not cut at now)
		expect(lay.contentWidth).toBeCloseTo(7 * 60 * px);
		expect(y.left + y.planWidth).toBeCloseTo(lay.contentWidth);
	});

	it('a running block has its planned part after now', () => {
		const a = task('a', { trackedSecs: 3600, stretches: [planned(at(8), at(9), at(10))] });
		const blocks = buildBlocks([a], tags, timer('a', 3600 + 1800), at(9, 30));
		expect(blocks[0]).toMatchObject({ running: true, end: at(9, 30), planEnd: at(10) });
		const [b] = layoutTimeline(blocks, 1000, at(9, 30)).blocks;
		expect(b.planFill).toBe(0);
		expect(b.planWidth).toBeGreaterThan(0);
	});

	it("plans the running block up to the timer's planned time and extends the strip past now to it", () => {
		const a = task('a');
		// 30 of 60 planned minutes run at 09:30: planned until 10:00 (drawn only, as blocks.rs saves no plan).
		const blocks = buildBlocks([a], tags, timer('a', 1800), at(9, 30));
		expect(blocks[0]).toMatchObject({
			running: true,
			start: at(9),
			end: at(9, 30),
			duePlanEnd: at(10)
		});
		expect(blocks[0].planEnd).toBeUndefined();
		const lay = layoutTimeline(blocks, 1000, at(9, 30));
		const [b] = lay.blocks;
		expect(b.planWidth).toBeCloseTo(30 * lay.pxPerMin);
		expect(b.planFill).toBe(0);
		expect(lay.nowLeft!).toBeLessThan(b.left + b.width + b.planWidth);
		// A long plan reaches past the minimum span: the strip ends exactly at the planned end.
		const long = layoutTimeline(
			buildBlocks([a], tags, { ...timer('a', 1800), plannedSecs: 4 * 3600 }, at(9, 30)),
			1000,
			at(9, 30)
		);
		const [c] = long.blocks;
		expect(c.left + c.width + c.planWidth).toBeCloseTo(long.contentWidth);
		// Past its planned time, and on a break, nothing is planned.
		expect(buildBlocks([a], tags, timer('a', 4000), at(9, 30))[0].duePlanEnd).toBeUndefined();
		expect(buildBlocks([a], tags, timer('a', 1800, true), at(9, 30))[0].duePlanEnd).toBeUndefined();
		// The plan is drawn only up to the next block: b is planned from 09:45.
		const nextTask = task('b', {
			stretches: [{ start: iso(at(9, 45)), end: iso(at(9, 45)), planEnd: iso(at(11)) }]
		});
		const next = layoutTimeline(
			buildBlocks([a, nextTask], tags, timer('a', 1800), at(9, 30)),
			1000,
			at(9, 30)
		);
		expect(next.blocks[0].planWidth).toBeCloseTo(15 * next.pxPerMin);
	});
});

describe('short breaks as dots on a continuous bar', () => {
	// Task a 09:00–11:00 with a break of `mins` minutes at 10:00 (a's second stretch starts after it).
	const day = (mins: number) =>
		buildBlocks(
			[
				task('a', { stretches: [str(at(9), at(10)), str(at(10, mins), at(11))] }),
				task('b', { title: 'Break', tagIds: ['brk'], stretches: [str(at(10), at(10, mins))] })
			],
			tags,
			null,
			at(23)
		);

	it('draws a break under 5 minutes and narrow on screen as a dot, the task bar joined across it', () => {
		const l = layoutTimeline(day(1), 1200, at(11)); // 8 px/min
		const [a1, brk, a2] = l.blocks;
		expect(brk.dot).toBe(true);
		expect(a1.dot).toBeUndefined();
		// The block before reaches over the break's time: no hole in the bar.
		expect(a1.left + a1.width).toBe(a2.left);
		expect(a1.joinRight).toBe(true);
		expect(a2.joinLeft).toBe(true);
		// One gradient over the whole run.
		const run = { left: a1.left, width: a2.left + a2.width - a1.left };
		expect(a1.run).toEqual(run);
		expect(a2.run).toEqual(run);
		// Flat where they join: no gap border, square corners.
		expect(blockClass(a1, 44, false, false)).toContain('rounded-r-none');
		expect(blockClass(a1, 44, false, false)).not.toContain('border-r');
		expect(blockClass(a2, 44, false, false)).toContain('rounded-l-none');
		expect(blockClass(a2, 44, false, false)).not.toContain('border-l');
		expect(breakDotLabel(brk)).toBe('Break 10:00, 1m');
	});

	it('keeps a break of 5 minutes or more as its own segment', () => {
		const l = layoutTimeline(day(5), 1200, at(11));
		expect(l.blocks.some((b) => b.dot || b.joinLeft || b.joinRight || b.run)).toBe(false);
	});

	it('makes a short break its own segment once it is wide enough for a label', () => {
		const fit = layoutTimeline(day(3), 1200, at(11)); // 24 px: a dot
		expect(fit.blocks[1].dot).toBe(true);
		const zoomed = layoutTimeline(day(3), 1200, at(11), 2.5); // 20 px/min: 60 px
		expect(zoomed.blocks[1].dot).toBeUndefined();
		expect(zoomed.blocks[0].joinRight).toBeUndefined();
	});

	it('never turns a task, the running break or a planned break into a dot', () => {
		const brk = { isBreak: true, running: false, start: at(10), end: at(10, 1) };
		expect(isBreakDot(brk, 8)).toBe(true);
		expect(isBreakDot({ ...brk, isBreak: false }, 8)).toBe(false);
		expect(isBreakDot({ ...brk, running: true }, 8)).toBe(false);
		expect(isBreakDot({ ...brk, planEnd: at(10, 30) }, 8)).toBe(false);
		expect(isBreakDot(brk, 44)).toBe(false);
	});

	it('draws the threshold exactly: under 5 minutes and under 44 px', () => {
		const brk = { isBreak: true, running: false, start: at(10), end: at(10, 5) - 1000 };
		expect(isBreakDot(brk, 43.9)).toBe(true);
		expect(isBreakDot({ ...brk, end: at(10, 5) }, 8)).toBe(false);
		expect(isBreakDot(brk, 44)).toBe(false);
	});
});

describe('a long task with 1-minute breaks', () => {
	it('reads as one bar with one title: the widest piece keeps it', () => {
		// Task a 08:00–13:00, cut by a 1-minute break at 09:00, 10:00 and 11:00; 11:01–13:00 is the widest piece.
		const cuts = [9, 10, 11];
		const pieces = [
			str(at(8), at(9)),
			str(at(9, 1), at(10)),
			str(at(10, 1), at(11)),
			str(at(11, 1), at(13))
		];
		const breaks = cuts.map((h) => str(at(h), at(h, 1)));
		const blocks = buildBlocks(
			[
				task('a', { stretches: pieces }),
				task('b', { title: 'Break', tagIds: ['brk'], stretches: breaks })
			],
			tags,
			null,
			at(23)
		);
		const l = layoutTimeline(blocks, 1200, at(13));
		const bars = l.blocks.filter((b) => !b.dot);
		expect(l.blocks.filter((b) => b.dot)).toHaveLength(3);
		expect(bars).toHaveLength(4);
		expect(bars.filter((b) => !b.untitled)).toEqual([bars[3]]);
		expect(new Set(bars.map((b) => JSON.stringify(b.run))).size).toBe(1);
	});
});

describe('timeOf', () => {
	it('is the inverse of pxOf', () => {
		const lay = { origin: at(9), pxPerMin: 2.5 };
		for (const ms of [at(9), at(9, 7), at(13, 45)])
			expect(timeOf(lay, pxOf(lay, ms))).toBeCloseTo(ms, 3);
		expect(timeOf(lay, 150)).toBe(at(9) + 60 * MINUTE);
	});
	it('counts from 0 without an origin', () => {
		expect(timeOf({ origin: null, pxPerMin: 1 }, 2)).toBe(2 * MINUTE);
	});
});
