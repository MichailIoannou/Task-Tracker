import { describe, expect, it } from 'vitest';
// @ts-expect-error -- @types/node is not installed; node:fs works at runtime under vitest.
import { readFileSync } from 'node:fs';
import { buildBlocks } from './timeline';
import type { Task } from './types';
import {
	MIN_BLOCK,
	addBreak,
	addPlanned,
	moveStretch,
	placeTask,
	resizePlannedEnd,
	resizeStretches,
	setTrackedRange,
	STEP,
	FALLBACK_STRETCH,
	ADDED_BREAK,
	fitDuration,
	TOUCH_GAP_MS,
	type EditResult,
	type RuleBlock
} from './timelineRules';

// The table shared with the Rust tests (`timeline/cases.rs`); Rust is the reference.
interface CaseBlock {
	task: string;
	start: string;
	end?: string;
	running?: true;
	break?: true;
	continued?: true;
	/** The planned end (null in an expectation: none). */
	planEnd?: string | null;
}
interface Case {
	name: string;
	/** Run by Rust only: the TS time() has no fractional seconds. */
	rustOnly?: true;
	/** Run by TS only: a block continued from the day before has no Rust case. */
	tsOnly?: true;
	now: string;
	blocks: CaseBlock[];
	/** Each named task's plan (duration) before the edit, in minutes (0 when not given). */
	plans?: Record<string, number>;
	op:
		| { kind: 'resize'; target: number; edge: 'start' | 'end'; to: string; steal?: boolean }
		| { kind: 'move'; target: number; to: string; steal?: boolean }
		| { kind: 'place'; task: string; to: string; plan: number }
		| { kind: 'build'; day: number }
		| { kind: 'planEnd'; target: number; to: string }
		| { kind: 'range'; target: number; start: string; end: string }
		| { kind: 'addPlanned'; task: string; start: string; end: string }
		| { kind: 'addBreak'; at: string };
	/** `minutes`: each named task's duration after the edit, in minutes (tasks at rest). */
	expect: { refused: true } | { blocks: CaseBlock[]; minutes?: Record<string, number> };
}
/**
 * `addBreak` returns only the span; as in Rust the break is a new task "Break" with one stretch
 * (a planned one is fully planned: start == end, its span the planned end), so it is shown as an
 * added change like `addPlanned`'s.
 */
function addedBreak(blocks: RuleBlock[], at: number, now: number): EditResult {
	const r = addBreak(blocks, at, now);
	if ('error' in r) return r;
	const { start, end, planned } = r;
	return {
		changes: [
			{
				taskId: 'Break',
				from: start,
				start,
				end: planned ? start : end,
				running: false,
				added: true,
				planEnd: planned ? end : null
			}
		]
	};
}
const FILE: {
	constants: Record<string, number | string>;
	cases: Case[];
} = JSON.parse(
	readFileSync(new URL('../../src-tauri/src/timeline/cases.json', import.meta.url), 'utf8')
);
const CASES = FILE.cases.filter((c) => !c.rustOnly);

/**
 * "HH:MM" or "HH:MM:SS" on 2026-03-10, local time; "+N " before it means N days later, and hour 24
 * is the midnight after the day (as in the Rust runner).
 */
const time = (s: string) => {
	const [, days = '0', clock] = /^(?:([+-]\d+) )?(.*)$/.exec(s)!;
	const [h, m, sec] = clock.split(':').map(Number);
	return new Date(2026, 2, 10 + Number(days), h, m, sec ?? 0).getTime();
};

describe('the shared timeline cases', () => {
	it('agrees with the Rust side on the constants', () => {
		// Only the numbers: the `_note` is prose.
		expect(
			Object.fromEntries(Object.entries(FILE.constants).filter(([, v]) => typeof v === 'number'))
		).toEqual({
			stepMs: STEP,
			minBlockMs: MIN_BLOCK,
			touchGapMs: TOUCH_GAP_MS,
			fallbackMs: FALLBACK_STRETCH,
			addedBreakMs: ADDED_BREAK
		});
	});

	it('has a useful number of cases', () => {
		expect(CASES.length).toBeGreaterThanOrEqual(40);
	});

	for (const c of CASES) {
		it(c.name, () => {
			const now = time(c.now);
			if (c.op.kind === 'build') {
				// What the timeline draws for a day (`day` days after the table's day), as `on_day` in `timeline/tests.rs`.
				const tasks = new Map<string, Task>();
				let running: { taskId: string; start: number } | null = null;
				for (const b of c.blocks) {
					const t =
						tasks.get(b.task) ??
						({ id: b.task, title: b.task, tagIds: [], stretches: [] } as unknown as Task);
					tasks.set(b.task, t);
					if (b.running) running = { taskId: b.task, start: time(b.start) };
					else
						t.stretches.push({
							start: new Date(time(b.start)).toISOString(),
							end: new Date(time(b.end!)).toISOString()
						});
				}
				for (const t of tasks.values())
					t.trackedSecs = t.stretches.reduce(
						(n, s) => n + (Date.parse(s.end) - Date.parse(s.start)) / 1000,
						0
					);
				const timer = running && {
					taskId: running.taskId,
					plannedSecs: 3600,
					elapsedSecs: (now - running.start) / 1000 + tasks.get(running.taskId)!.trackedSecs,
					isBreak: false,
					resumeTaskId: null
				};
				const day = time('00:00') + c.op.day * 86_400_000 + 12 * 3_600_000;
				const got = buildBlocks([...tasks.values()], [], timer, now, now, day).map((b) => ({
					taskId: b.taskId,
					start: b.start,
					end: b.end,
					planEnd: b.planEnd ?? null
				}));
				const want = (c.expect as { blocks: CaseBlock[] }).blocks.map((b) => ({
					taskId: b.task,
					start: time(b.start),
					end: b.end ? time(b.end) : now,
					planEnd: b.planEnd ? time(b.planEnd) : null
				}));
				expect(got).toEqual(want);
				return;
			}
			const blocks: RuleBlock[] = c.blocks.map((b) => ({
				taskId: b.task,
				start: time(b.start),
				end: b.running ? now : time(b.end!),
				running: !!b.running,
				isBreak: !!b.break,
				continued: !!b.continued,
				...(b.planEnd ? { planEnd: time(b.planEnd) } : {})
			}));
			const ref = (k: number) => ({ taskId: blocks[k].taskId, start: blocks[k].start });
			const op = c.op;
			const res: EditResult =
				op.kind === 'place'
					? placeTask(
							blocks,
							op.task,
							op.plan * 60_000 -
								blocks
									.filter((b) => b.taskId === op.task && !b.running)
									.reduce((n, b) => n + b.end - b.start, 0),
							time(op.to),
							now
						)
					: op.kind === 'planEnd'
						? resizePlannedEnd(blocks, ref(op.target), time(op.to))
						: op.kind === 'range'
							? setTrackedRange(blocks, ref(op.target), time(op.start), time(op.end), now)
							: op.kind === 'addBreak'
								? addedBreak(blocks, time(op.at), now)
								: op.kind === 'addPlanned'
									? addPlanned(blocks, op.task, time(op.start), time(op.end), now)
									: op.kind === 'move'
										? moveStretch(blocks, ref(op.target), time(op.to), now, op.steal ?? true)
										: resizeStretches(
												blocks,
												ref(op.target),
												op.edge,
												time(op.to),
												now,
												op.steal ?? true
											);
			if ('refused' in c.expect) {
				expect(res).toHaveProperty('error');
				return;
			}
			if ('error' in res) throw new Error(`refused: ${res.error}`);
			const added = res.changes
				.filter((x) => x.added)
				.map((x) => ({
					taskId: x.taskId,
					start: x.start,
					end: x.end,
					running: x.running,
					planEnd: x.planEnd ?? null
				}));
			const after = blocks
				.map((b) => {
					const ch = res.changes.find((x) => x.taskId === b.taskId && x.from === b.start);
					// A change without `planEnd` keeps the block's planned end.
					const planEnd = ch?.planEnd === undefined ? (b.planEnd ?? null) : ch.planEnd;
					return ch
						? { ...b, start: ch.start, end: ch.end, removed: ch.removed, planEnd }
						: { ...b, planEnd };
				})
				.filter((b) => !('removed' in b && b.removed))
				.map((b) => ({
					taskId: b.taskId,
					start: b.start,
					end: b.end,
					running: b.running,
					planEnd: b.planEnd
				}));
			after.push(...added);
			after.sort((a, b) => a.start - b.start || a.end - b.end);
			const want = c.expect.blocks.map((b) => ({
				taskId: b.task,
				start: time(b.start),
				end: b.running ? now : time(b.end!),
				running: !!b.running,
				planEnd: b.planEnd ? time(b.planEnd) : null
			}));
			expect(after).toEqual(want);
			// Every task keeps its plan (`plans`, a placed task's `plan`; 0 when not given), raised to its
			// tracked time when that grew past it (`fitDuration`).
			for (const [task, minutes] of Object.entries(c.expect.minutes ?? {})) {
				const mine = after.filter((b) => b.taskId === task);
				const tracked = mine.reduce((n, b) => n + (b.end - b.start) / 1000, 0);
				const plan = op.kind === 'place' && task === op.task ? op.plan : (c.plans?.[task] ?? 0);
				expect(fitDuration(plan / 60, tracked) * 60).toBeCloseTo(minutes);
			}
		});
	}
});

describe('joining touching blocks of one task', () => {
	const day = (d: number, h: number, m = 0) => new Date(2026, 2, d, h, m).getTime();
	it('does not join a block ending at midnight with one starting then', () => {
		const blocks: RuleBlock[] = [
			{ taskId: 'a', start: day(10, 23, 30), end: day(11, 0) },
			{ taskId: 'a', start: day(11, 0), end: day(11, 0, 30) }
		];
		const res = resizeStretches(
			blocks,
			{ taskId: 'a', start: day(10, 23, 30) },
			'start',
			day(10, 23, 15),
			day(11, 1)
		);
		if ('error' in res) throw new Error(res.error);
		expect(res.changes).toHaveLength(1);
		expect(res.changes[0]).toMatchObject({ start: day(10, 23, 15), end: day(11, 0) });
	});

	it('joins touching blocks and removes the later one', () => {
		const blocks: RuleBlock[] = [
			{ taskId: 'a', start: day(10, 9), end: day(10, 9, 30) },
			{ taskId: 'a', start: day(10, 10), end: day(10, 10, 30) }
		];
		const res = moveStretch(
			blocks,
			{ taskId: 'a', start: day(10, 10) },
			day(10, 9, 30),
			day(10, 12)
		);
		if ('error' in res) throw new Error(res.error);
		expect(res.changes).toHaveLength(2);
		expect(res.changes).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ from: day(10, 9), start: day(10, 9), end: day(10, 10) }),
				expect.objectContaining({ from: day(10, 10), removed: true })
			])
		);
	});
});

describe('a block continued from the day before', () => {
	const at = (h: number, m = 0) => new Date(2026, 2, 11, h, m).getTime();
	const blocks: RuleBlock[] = [
		{ taskId: 'a', start: at(0), end: at(1), continued: true },
		{ taskId: 'b', start: at(1), end: at(2) }
	];
	it('is a wall: nothing is taken from it', () => {
		const res = resizeStretches(blocks, { taskId: 'b', start: at(1) }, 'start', at(0, 30), at(12));
		if ('error' in res) throw new Error(res.error);
		expect(res.changes).toEqual([]);
	});
});
