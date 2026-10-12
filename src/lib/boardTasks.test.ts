import { describe, expect, it } from 'vitest';
import { boardTasks } from './boardTasks';
import type { Task } from './types';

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
