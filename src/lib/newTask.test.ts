import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DURATION_STEP } from './tracking';
import { timer } from './stores/timer.svelte';
import type { Task, Timer } from './types';
import { startNewTask, submitNewTask } from './newTask';

const api = vi.hoisted(() => ({
	order: [] as string[],
	created: [] as Record<string, unknown>[],
	started: [] as [unknown, number][]
}));
vi.mock('$lib/api', () => ({
	createTask: (input: Record<string, unknown>) => {
		api.order.push('create');
		api.created.push(input);
		return Promise.resolve({ id: 't1', ...input });
	},
	startTimer: (task: unknown, overrun: number) => {
		api.started.push([task, overrun]);
		return Promise.resolve();
	}
}));

const running = (over: Partial<Timer>) => ({ isBreak: false, ...over }) as Timer;

beforeEach(() => {
	api.order.length = 0;
	api.created.length = 0;
	api.started.length = 0;
	timer.set(null);
});

describe('startNewTask', () => {
	it('creates an In Progress task for today with the default duration and starts its timer', async () => {
		const task = await startNewTask('Write', ['a']);
		expect(api.created).toHaveLength(1);
		expect(api.created[0]).toMatchObject({
			title: 'Write',
			status: 'in-progress',
			duration: DURATION_STEP,
			tagIds: ['a']
		});
		expect(api.created[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		expect(api.started).toEqual([[task, 0]]);
	});

	it('hands an overrunning timer`s overrun to the new task', async () => {
		timer.set(running({ elapsedSecs: 4000, plannedSecs: 1000 }));
		await startNewTask('Next', []);
		expect(api.started[0][1]).toBe(3000);
		expect(api.created[0].duration as number).toBeGreaterThan(0);
	});

	it('ignores a break timer`s overrun', async () => {
		timer.set(running({ isBreak: true, elapsedSecs: 4000, plannedSecs: 1000 }));
		await startNewTask('Next', []);
		expect(api.started[0][1]).toBe(0);
		expect(api.created[0].duration).toBe(DURATION_STEP);
	});
});

describe('submitNewTask', () => {
	it('does nothing for blank text', async () => {
		const onStart = vi.fn();
		expect(await submitNewTask('   ', onStart)).toBeUndefined();
		expect(onStart).not.toHaveBeenCalled();
		expect(api.created).toHaveLength(0);
	});

	it('trims the title, calls onStart first, and defaults to no tags', async () => {
		const task = (await submitNewTask('  Hi  ', (t) => api.order.push(`start:${t}`))) as Task;
		expect(api.order).toEqual(['start:Hi', 'create']);
		expect(task.title).toBe('Hi');
		expect(api.created[0].tagIds).toEqual([]);
	});

	it('works without onStart and passes tagIds on', async () => {
		await submitNewTask('x', undefined, ['a', 'b']);
		expect(api.created[0].tagIds).toEqual(['a', 'b']);
	});
});
