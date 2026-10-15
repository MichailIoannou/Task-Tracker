import { describe, expect, it } from 'vitest';
import { clock } from '$lib/dates';
import {
	breakBoxAction,
	canResume,
	dayRunning,
	hoursSince,
	newTaskTiming,
	popupIdleHides,
	popupShouldShow,
	recentTags,
	stoppedAtLabel,
	timerAction,
	currentTimerAction,
	timerView,
	canAdjustDuration,
	DURATION_STEP,
	stepDuration
} from './tracking';
import type { DayTracker, Tag, Task, Timer } from './types';

const timer = (taskId: string, isBreak = false, resumeTaskId: string | null = null): Timer => ({
	taskId,
	plannedSecs: 900,
	elapsedSecs: 0,
	isBreak,
	resumeTaskId
});

describe('timerAction', () => {
	it.each([
		['tracked break', { id: 'a', status: 'in-progress' }, timer('a', true, 'b'), 'resume'],
		['break with nothing to resume', { id: 'a', status: 'in-progress' }, timer('a', true), null],
		['tracked', { id: 'a', status: 'in-progress' }, timer('a'), 'pause'],
		['tracked but done', { id: 'a', status: 'done' }, timer('a'), 'pause'],
		['not tracked', { id: 'a', status: 'todo' }, timer('b'), 'start'],
		['no timer', { id: 'a', status: 'todo' }, null, 'start'],
		['done, not tracked', { id: 'a', status: 'done' }, timer('b'), null],
		['done, no timer', { id: 'a', status: 'done' }, null, null]
	] as const)('%s', (_name, task, t, expected) => {
		expect(timerAction(task, t)).toBe(expected);
	});
});

describe('currentTimerAction', () => {
	it('pauses a running timer, resumes a break with a task to return to, else offers nothing', () => {
		expect(currentTimerAction(timer('a'))).toBe('pause');
		expect(currentTimerAction(null)).toBe(null);
		expect(currentTimerAction(timer('a', true, 'b'))).toBe('resume');
		expect(currentTimerAction(timer('a', true))).toBe(null);
	});
});

describe('canResume', () => {
	it('is only true for a break with a task to return to', () => {
		expect(canResume(timer('a', true, 'b'))).toBe(true);
		expect(canResume(timer('a', true))).toBe(false);
		expect(canResume(timer('a', false, 'b'))).toBe(false);
		expect(canResume(null)).toBe(false);
	});
});

describe('breakBoxAction', () => {
	it('resumes a break that has a task to return to, even when the day is not running', () => {
		expect(breakBoxAction(timer('a', true, 'b'), true)).toBe('resume');
		expect(breakBoxAction(timer('a', true, 'b'), false)).toBe('resume');
	});
	it('starts the day when it is not running', () => {
		expect(breakBoxAction(null, false)).toBe('start-day');
		expect(breakBoxAction(timer('a'), false)).toBe('start-day');
	});
	it('pauses a running task into a break', () => {
		expect(breakBoxAction(timer('a'), true)).toBe('pause');
	});
	it('adds a break when idle', () => {
		expect(breakBoxAction(null, true)).toBe('add-break');
	});
	it('does nothing (disabled) on a break with nothing to return to', () => {
		expect(breakBoxAction(timer('a', true), true)).toBe('none');
		expect(breakBoxAction(timer('a', true), false)).toBe('none');
	});
});

describe('dayRunning', () => {
	const day = (frozenSince: string | null): DayTracker => ({
		date: '2026-01-01',
		startedAt: '2026-01-01T09:00:00Z',
		frozenSince
	});

	it('is on for a started day only', () => {
		expect(dayRunning(null)).toBe(false);
		expect(dayRunning(day(null))).toBe(true);
		expect(dayRunning(day('2026-01-01T10:00:00Z'))).toBe(false);
	});
});

describe('timerView', () => {
	const t = (elapsedSecs: number, plannedSecs: number, isBreak = false): Timer => ({
		...timer('a', isBreak),
		elapsedSecs,
		plannedSecs
	});

	it('shows nothing without a timer', () => {
		expect(timerView(null)).toEqual({ onBreak: false, tracking: false, value: 0, overTime: false });
	});

	it('is green and fills with the planned time while a task is within it', () => {
		expect(timerView(t(300, 900))).toEqual({
			onBreak: false,
			tracking: true,
			value: 1 / 3,
			overTime: false
		});
	});

	it('is red and overflows once the task is past its time', () => {
		expect(timerView(t(1800, 900))).toEqual({
			onBreak: false,
			tracking: false,
			value: 2,
			overTime: true
		});
	});

	it('is red during a break and wraps every 15 minutes', () => {
		expect(timerView(t(1350, 0, true))).toEqual({
			onBreak: true,
			tracking: false,
			value: 0.5,
			overTime: false
		});
	});
});

describe('stoppedAtLabel', () => {
	const now = new Date(2026, 5, 15, 18, 0);

	it('shows only the time for earlier today', () => {
		const at = new Date(2026, 5, 15, 9, 30);
		expect(stoppedAtLabel(at.toISOString(), now)).toBe(clock(at));
	});

	it('prefixes the date for a previous day', () => {
		const at = new Date(2026, 5, 14, 23, 45);
		expect(stoppedAtLabel(at.toISOString(), now)).toBe(`${at.toLocaleDateString()} ${clock(at)}`);
	});
});

describe('hoursSince', () => {
	it.each([
		[0, 0],
		[1800_000, 0.5],
		[3 * 3600_000, 3]
	])('%i ms after -> %f h', (delta, expected) => {
		const at = new Date(2026, 5, 15, 9, 0);
		expect(hoursSince(at.toISOString(), at.getTime() + delta)).toBeCloseTo(expected);
	});
});

describe('popupShouldShow', () => {
	it.each([
		['not tracking', false, 'a', 'a', true],
		['new task', true, 'b', 'a', true],
		['first task', true, 'a', undefined, true],
		['same task', true, 'a', 'a', false]
	])('%s', (_name, tracking, taskId, shownFor, expected) => {
		expect(popupShouldShow(tracking, taskId, shownFor)).toBe(expected);
	});
});

describe('popupIdleHides', () => {
	it.each([
		[true, '', true],
		[true, 'x', false],
		[false, '', false],
		[false, 'x', false]
	])('tracking %s, typed %j -> %s', (tracking, typed, expected) => {
		expect(popupIdleHides(tracking, typed)).toBe(expected);
	});
});

describe('newTaskTiming', () => {
	const t = (elapsedSecs: number, isBreak = false): Timer => ({
		...timer('a', isBreak),
		elapsedSecs
	});

	it.each([
		['no timer', null, 0, 0.25],
		['within plan', t(600), 0, 0.25],
		['exactly planned', t(900), 0, 0.25],
		['break', t(2000, true), 0, 0.25],
		['short overrun', t(1000), 100, 2 / 60],
		['long overrun', t(900 + 3600), 3600, 1]
	])('%s', (_name, tm, overrunSecs, duration) => {
		expect(newTaskTiming(tm)).toEqual({ overrunSecs, duration });
	});
});

describe('recentTags', () => {
	const tag = (id: string, name = id): Tag => ({ id, name, color: 'nord11', track: true });
	const all = [tag('a'), tag('b'), tag('c'), tag('d'), tag('e'), tag('br', 'Break')];
	const task = (updatedAt: string, tagIds: string[]) => ({ updatedAt, tagIds }) as Task;

	it('lists the newest tasks tags first, once each, up to the limit', () => {
		const tasks = [
			task('2026-10-01T10:00:00Z', ['e']),
			task('2026-10-03T10:00:00Z', ['a', 'b']),
			task('2026-10-02T10:00:00Z', ['b', 'c', 'd']),
			task('2026-10-04T10:00:00Z', [])
		];
		expect(recentTags(tasks, all).map((t) => t.id)).toEqual(['a', 'b', 'c', 'd']);
		expect(recentTags(tasks, all, 2).map((t) => t.id)).toEqual(['a', 'b']);
	});

	it('skips the Break tag and unknown ids', () => {
		expect(recentTags([task('2026-10-01T10:00:00Z', ['br', 'zz', 'a'])], all)).toEqual([all[0]]);
	});
});

describe('canAdjustDuration', () => {
	const t = (elapsedSecs: number, isBreak = false): Timer => ({
		...timer('a', isBreak),
		elapsedSecs,
		plannedSecs: 900
	});

	it('is offered within the planned time and in overtime, not on a break or without a timer', () => {
		expect(canAdjustDuration(timerView(t(300)))).toBe(true);
		expect(canAdjustDuration(timerView(t(1800)))).toBe(true);
		expect(canAdjustDuration(timerView(t(300, true)))).toBe(false);
		expect(canAdjustDuration(timerView(null))).toBe(false);
	});
});

describe('stepDuration', () => {
	it('adds or subtracts one step and never goes below the minimum', () => {
		expect(stepDuration(1, 1, DURATION_STEP)).toBe(1 + DURATION_STEP);
		expect(stepDuration(1, -1, DURATION_STEP)).toBe(1 - DURATION_STEP);
		expect(stepDuration(DURATION_STEP, -1, DURATION_STEP)).toBe(DURATION_STEP);
		expect(stepDuration(0.1, -1, 0)).toBe(0);
	});
});
