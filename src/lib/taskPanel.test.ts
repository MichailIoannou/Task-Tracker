import { beforeEach, describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({
	goto: vi.fn(),
	pushState: vi.fn(),
	replaceState: vi.fn(),
	page: { url: { pathname: '/today' }, state: {} as { taskId?: string } },
	phone: false
}));
vi.mock('$app/navigation', () => ({
	goto: nav.goto,
	pushState: nav.pushState,
	replaceState: nav.replaceState
}));
vi.mock('$app/state', () => ({ page: nav.page }));
vi.mock('$lib/platform', () => ({
	get isPhone() {
		return nav.phone;
	}
}));

import { closeTask, openTask, taskHref, taskOpen } from './taskPanel';

beforeEach(() => {
	vi.clearAllMocks();
	nav.phone = false;
	nav.page.url.pathname = '/today';
	nav.page.state = {};
	vi.stubGlobal('history', { length: 1, back: vi.fn() });
});

describe('taskHref', () => {
	it('is the task page path', () => expect(taskHref('abc')).toBe('/task/abc'));
});

describe('openTask', () => {
	it('desktop pushes a shallow route', () => {
		openTask('a');
		expect(nav.pushState).toHaveBeenCalledWith('', { taskId: 'a' });
		expect(nav.goto).not.toHaveBeenCalled();
	});

	it('phone navigates to the task page', () => {
		nav.phone = true;
		openTask('a');
		expect(nav.goto).toHaveBeenCalledWith('/task/a');
		expect(nav.pushState).not.toHaveBeenCalled();
	});
});

describe('taskOpen', () => {
	it('is false on a plain tab', () => expect(taskOpen()).toBe(false));
	it('is true on a task page', () => {
		nav.page.url.pathname = '/task/a';
		expect(taskOpen()).toBe(true);
	});
	it('is true with a panel in the page state', () => {
		nav.page.state = { taskId: 'a' };
		expect(taskOpen()).toBe(true);
	});
});

describe('closeTask', () => {
	it('goes back when there is history', () => {
		vi.stubGlobal('history', { length: 3, back: vi.fn() });
		closeTask();
		expect(history.back).toHaveBeenCalled();
		expect(nav.goto).not.toHaveBeenCalled();
		expect(nav.replaceState).not.toHaveBeenCalled();
	});

	it('without history the phone goes to Today', () => {
		nav.phone = true;
		closeTask();
		expect(nav.goto).toHaveBeenCalledWith('/today');
	});

	it('without history the desktop just clears the panel', () => {
		closeTask();
		expect(nav.replaceState).toHaveBeenCalledWith('', {});
		expect(nav.goto).not.toHaveBeenCalled();
	});
});
