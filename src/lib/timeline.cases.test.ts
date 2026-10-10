import { describe, expect, it } from 'vitest';
// @ts-expect-error -- @types/node is not installed; node:fs works at runtime under vitest.
import { readFileSync } from 'node:fs';
import {
	moveStretch,
	resizeStretches,
	swapStretches,
	type EditResult,
	type RuleBlock
} from './timelineRules';

// The table shared with the Rust tests (`timeline/tests.rs`); Rust is the reference.
interface CaseBlock {
	task: string;
	start: string;
	end?: string;
	running?: true;
}
interface Case {
	name: string;
	now: string;
	blocks: CaseBlock[];
	op:
		| { kind: 'resize'; target: number; edge: 'start' | 'end'; to: string; steal?: boolean }
		| { kind: 'move'; target: number; to: string }
		| { kind: 'swap'; a: number; b: number };
	expect: { refused: true } | { blocks: CaseBlock[] };
}
const CASES: Case[] = JSON.parse(
	readFileSync(new URL('../../src-tauri/src/timeline/cases.json', import.meta.url), 'utf8')
);

/**
 * "HH:MM" or "HH:MM:SS" on 2026-03-10, local time; "+N " before it means N days later, and hour 24
 * is the midnight after the day (as in the Rust runner).
 */
const time = (s: string) => {
	const [, days = '0', clock] = /^(?:\+(\d+) )?(.*)$/.exec(s)!;
	const [h, m, sec] = clock.split(':').map(Number);
	return new Date(2026, 2, 10 + Number(days), h, m, sec ?? 0).getTime();
};

describe('the shared timeline cases', () => {
	it('has a useful number of cases', () => {
		expect(CASES.length).toBeGreaterThanOrEqual(30);
	});

	for (const c of CASES) {
		it(c.name, () => {
			const now = time(c.now);
			const blocks: RuleBlock[] = c.blocks.map((b) => ({
				taskId: b.task,
				start: time(b.start),
				end: b.running ? now : time(b.end!),
				running: !!b.running
			}));
			const ref = (k: number) => ({ taskId: blocks[k].taskId, start: blocks[k].start });
			const op = c.op;
			const res: EditResult =
				op.kind === 'swap'
					? swapStretches(blocks, ref(op.a), ref(op.b))
					: op.kind === 'move'
						? moveStretch(blocks, ref(op.target), time(op.to), now)
						: resizeStretches(blocks, ref(op.target), op.edge, time(op.to), now, op.steal ?? true);
			if ('refused' in c.expect) {
				expect(res).toHaveProperty('error');
				return;
			}
			if ('error' in res) throw new Error(`refused: ${res.error}`);
			const after = blocks
				.map((b) => {
					const ch = res.changes.find((x) => x.taskId === b.taskId && x.from === b.start);
					return ch ? { ...b, start: ch.start, end: ch.end, removed: ch.removed } : b;
				})
				.filter((b) => !('removed' in b && b.removed))
				.map((b) => ({ taskId: b.taskId, start: b.start, end: b.end, running: b.running }));
			after.sort((a, b) => a.start - b.start || a.end - b.end);
			const want = c.expect.blocks.map((b) => ({
				taskId: b.task,
				start: time(b.start),
				end: b.running ? now : time(b.end!),
				running: !!b.running
			}));
			expect(after).toEqual(want);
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
