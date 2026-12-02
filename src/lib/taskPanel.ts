import { goto, pushState, replaceState } from '$app/navigation';
import { page } from '$app/state';
import { isPhone } from '$lib/platform';

// Phone: a task is a page. Desktop: a panel over the current tab (shallow route).
// Links to a task must use taskHref so the (main) layout's click interceptor catches them.
export const taskHref = (id: string) => `/task/${id}`;

export function openTask(id: string) {
	if (isPhone) goto(taskHref(id));
	else pushState('', { taskId: id });
}

export const taskOpen = () => page.url.pathname.startsWith('/task/') || !!page.state.taskId;

// Goes back through history; with none (opened from a notification or a fresh window) there is
// nothing to go back to, so the phone goes to Today and the desktop just closes the panel.
export function closeTask() {
	if (history.length > 1) history.back();
	else if (isPhone) goto('/today');
	else replaceState('', {});
}

/** Shows another task in place of the open one (no new history entry): the panel, or the task page. */
export function switchTask(id: string) {
	if (isPhone || page.url.pathname.startsWith('/task/')) goto(taskHref(id), { replaceState: true });
	else replaceState('', { taskId: id });
}
