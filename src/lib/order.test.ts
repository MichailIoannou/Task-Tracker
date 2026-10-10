import { describe, expect, it } from 'vitest';
import { chronological, firstStart, timedCount } from './order';
import type { Task, Timer } from './types';

const at = (h: number, m = 0) => new Date(2026, 9, 9, h, m).getTime();
const iso = (ms: number) => new Date(ms).toISOString();
const span = (a: number, b: number) => ({ start: iso(a), end: iso(b) });
const task = (id: string, stretches: Task['stretches'] = [], p: Partial<Task> = {}): Task => ({
	id,
	title: id,
	date: '2026-10-09',
	duration: 0,
	status: 'todo',
	tagIds: [],
	description: '',
	customProperties: [],
	completedAt: null,
	createdAt: '',
	updatedAt: '',
	tracked: stretches.length > 0,
	trackedSecs: 0,
	stretches,
	...p
});
const ids = (l: Task[]) => l.map((t) => t.id).join('');

describe('chronological', () => {
	it('puts timed tasks first by first start, then the rest in the given order', () => {
		const list = [
			task('a'),
			task('b', [span(at(10), at(11))]),
			task('c'),
			task('d', [span(at(8), at(9)), span(at(12), at(13))])
		];
		expect(ids(chronological(list))).toBe('dbac');
	});

	it('uses the earliest stretch, wherever it is in the list', () => {
		const list = [
			task('a', [span(at(11), at(12)), span(at(7), at(8))]),
			task('b', [span(at(9), at(10))])
		];
		expect(ids(chronological(list))).toBe('ab');
	});

	it('keeps the given order for equal starts and does not change the input', () => {
		const list = [task('a', [span(at(9), at(10))]), task('b', [span(at(9), at(9, 30))])];
		expect(ids(chronological(list))).toBe('ab');
		expect(ids(chronological([...list].reverse()))).toBe('ba');
		expect(ids(list)).toBe('ab');
	});

	it('keeps the manual order of untimed tasks, and of tasks with no start (old tracked time)', () => {
		const list = [task('c'), task('a', [], { tracked: true, trackedSecs: 900 }), task('b')];
		expect(ids(chronological(list))).toBe('cab');
	});

	it('counts the running task without saved stretches as started at its open stretch', () => {
		const now = at(10, 30);
		const timer: Timer = {
			taskId: 'r',
			plannedSecs: 3600,
			elapsedSecs: 30 * 60,
			isBreak: false,
			resumeTaskId: null
		};
		const list = [
			task('x'),
			task('r'),
			task('y', [span(at(11), at(11, 15))]),
			task('z', [span(at(9), at(9, 15))])
		];
		expect(firstStart(list[1], timer, now)).toBe(at(10));
		expect(ids(chronological(list, timer, now))).toBe('zryx');
		expect(timedCount(list, timer, now)).toBe(3);
		// Without the timer, it is just another untimed task.
		expect(ids(chronological(list, null, now))).toBe('zyxr');
	});

	it('a running task with saved stretches keeps its first start', () => {
		const now = at(12);
		const timer: Timer = {
			taskId: 'r',
			plannedSecs: 0,
			elapsedSecs: 3600 + 600,
			isBreak: false,
			resumeTaskId: null
		};
		const r = task('r', [span(at(8), at(9))], { trackedSecs: 3600 });
		expect(firstStart(r, timer, now)).toBe(at(8));
		expect(ids(chronological([task('a', [span(at(9), at(10))]), r], timer, now))).toBe('ra');
	});

	it('ignores unparseable stretches', () => {
		expect(firstStart(task('a', [{ start: 'nope', end: 'nope' }]), null, 0)).toBeNull();
	});
});
