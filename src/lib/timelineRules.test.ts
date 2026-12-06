import { describe, expect, it } from 'vitest';
import {
	MINUTE,
	QUARTER,
	namesBlock,
	nextStop,
	planTask,
	resizePlannedEnd,
	floorToQuarter,
	roundToMinute,
	resizeStretches
} from './timelineRules';

const at = (h: number, m = 0, s = 0, day = 9) => new Date(2026, 9, day, h, m, s).getTime();

describe('editing planned time', () => {
	const now = at(10);
	const blockOf = (id: string, start: number, end: number, planEnd?: number) => ({
		taskId: id,
		title: id,
		start,
		end,
		isBreak: false,
		running: false,
		solidEnd: end,
		colorClass: '',
		...(planEnd ? { planEnd } : {})
	});

	it('the planned end grows into free time, up to the next block, and may lie in the future', () => {
		const blocks = [blockOf('a', at(9), at(9, 30)), blockOf('b', at(11, 30), at(11, 45))];
		const grown = resizePlannedEnd(blocks, blocks[0], at(11));
		expect(grown).toEqual({ changes: [expect.objectContaining({ planEnd: at(11) })] });
		const walled = resizePlannedEnd(blocks, blocks[0], at(13));
		expect(walled).toEqual({ changes: [expect.objectContaining({ planEnd: at(11, 30) })] });
	});

	it('a planned end dragged back to the tracked end clears the plan', () => {
		const a = [blockOf('a', at(9), at(9, 30), at(11))];
		expect(resizePlannedEnd(a, a[0], at(9))).toEqual({
			changes: [expect.objectContaining({ planEnd: null })]
		});
	});

	it('the left edge keeps the planned end; a fully planned block has no tracked edge', () => {
		const a = [blockOf('a', at(9), at(9, 30), at(11))];
		const res = resizeStretches(a, a[0], 'start', at(8, 30), now);
		expect(res).toEqual({
			changes: [expect.objectContaining({ start: at(8, 30), end: at(9, 30) })],
			at: at(8, 30)
		});
		const f = [blockOf('f', at(11), at(11), at(12))];
		expect('error' in resizeStretches(f, f[0], 'start', at(10, 30), now)).toBe(true);
	});

	it("a growing tracked end takes a planned block's time without consuming its plan", () => {
		const blocks = [blockOf('a', at(9), at(9, 30)), blockOf('b', at(9, 30), at(9, 45), at(11))];
		const res = resizeStretches(blocks, blocks[0], 'end', at(10), at(12));
		expect(res).toEqual({
			changes: [
				expect.objectContaining({ taskId: 'b', start: at(10), end: at(10) }),
				expect.objectContaining({ taskId: 'a', start: at(9), end: at(10) })
			],
			at: at(10)
		});
	});

	it('planning a task in the future takes its remaining time, stops at the next block, refuses taken time', () => {
		const blocks = [blockOf('a', at(12), at(12), at(13))];
		const res = planTask(blocks, 'p', 90 * MINUTE, at(11), now);
		expect(res).toEqual({
			changes: [
				expect.objectContaining({
					taskId: 'p',
					start: at(11),
					end: at(11),
					planEnd: at(12),
					added: true
				})
			]
		});
		expect('error' in planTask(blocks, 'p', 30 * MINUTE, at(12, 30), now)).toBe(true);
		expect('error' in planTask(blocks, 'p', 30 * MINUTE, at(9), now)).toBe(true);
	});
});

describe('nextStop', () => {
	const block = (id: string, start: number, end: number) => ({
		taskId: id,
		title: id,
		start,
		end,
		isBreak: false,
		running: false,
		solidEnd: end,
		colorClass: ''
	});
	const blocks = [block('a', at(8, 13), at(8, 24)), block('b', at(8, 52), at(9, 30))];
	const next = (end: number, dir: 1 | -1 = 1) =>
		nextStop([{ ...blocks[0], end }, blocks[1]], blocks[0], 'end', dir, at(12));

	it('steps to the next stop, through the neighbour, ending a minute short of its end', () => {
		expect(nextStop(blocks, blocks[0], 'end', 1, at(12))).toBe(at(8, 25));
		// Whole minutes: up to the neighbour's start and on through it.
		let t = at(8, 50);
		const walk = [];
		for (let k = 0; k < 3; k++) {
			t = next(t) ?? -1;
			walk.push(t);
		}
		expect(walk).toEqual([at(8, 51), at(8, 52), at(8, 53)]);
		// An edge between two minutes goes to the whole minute.
		expect(next(at(8, 50, 20))).toBe(at(8, 51));
		expect(next(at(8, 50, 20), -1)).toBe(at(8, 50));
		expect(next(at(9, 28))).toBe(at(9, 29));
		// The last minute of the neighbour holds no stop, but its far edge does: the edge may pass it.
		expect(next(at(9, 29))).toBe(at(9, 30));
		expect(next(at(9, 30))).toBe(at(9, 31));
	});

	it('the inner floor is the last stop on that side', () => {
		expect(next(at(8, 14), -1)).toBeNull();
		expect(next(at(8, 15), -1)).toBe(at(8, 14));
	});
});

describe('roundToMinute', () => {
	it('rounds to the nearest whole minute, half up', () => {
		expect(roundToMinute(at(10, 5, 29))).toBe(at(10, 5));
		expect(roundToMinute(at(10, 5, 30))).toBe(at(10, 6));
		expect(roundToMinute(at(10, 5))).toBe(at(10, 5));
	});
});

describe('floorToQuarter', () => {
	it('floors to the quarter hour', () => {
		expect(floorToQuarter(at(10, 14, 59))).toBe(at(10));
		expect(floorToQuarter(at(10, 15))).toBe(at(10) + QUARTER);
		expect(floorToQuarter(at(10, 44))).toBe(at(10, 30));
	});
});

describe('namesBlock', () => {
	const b = { taskId: 'a', start: 10_000 };
	it('names a block by its task and exact start', () => {
		expect(namesBlock(b, 'a', 10_000)).toBe(true);
		expect(namesBlock(b, 'a', 10_001)).toBe(false);
		expect(namesBlock(b, 'b', 10_000)).toBe(false);
	});

	it('lets the running block start up to 3 s off', () => {
		const running = { ...b, running: true };
		expect(namesBlock(running, 'a', 13_000)).toBe(true);
		expect(namesBlock(running, 'a', 7_000)).toBe(true);
		expect(namesBlock(running, 'a', 13_001)).toBe(false);
	});
});
