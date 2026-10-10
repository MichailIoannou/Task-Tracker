import { expect, test } from '@playwright/test';
import { calls, openApp } from '../helpers';

const column = (page: import('@playwright/test').Page, name: string) =>
	page.getByRole('region', { name, exact: true });

// Both tests drive Playwright's native `dragTo` / a hand-built DataTransfer; see each test.

test('dragging a card to another column changes its status', async ({ page }) => {
	await openApp(page, '/today');
	const card = column(page, 'Todo').locator('[data-task-id]', { hasText: 'Review pull requests' });
	const id = await card.getAttribute('data-task-id');

	// Native HTML5 drag: Chromium fires dragstart / dragover / drop for real pointer-driven drags.
	await card.dragTo(column(page, 'Done').getByRole('button', { name: 'New Task' }));

	await expect(
		column(page, 'Done').locator('[data-task-id]', { hasText: 'Review pull requests' })
	).toBeVisible();
	const updates = await calls(page, 'update_task');
	expect(updates).toHaveLength(1);
	expect(updates[0].args.task).toMatchObject({ id, status: 'done' });
});

test('dropping text on a column creates one task per line', async ({ page }) => {
	await openApp(page, '/today');
	const col = column(page, 'In Progress');
	// Synthetic drop: a text drag from another program cannot be made with the mouse.
	await col.evaluate((el) => {
		const dt = new DataTransfer();
		dt.setData('text/plain', 'First dropped (0:30) [Work]\nSecond dropped (1:00)');
		for (const type of ['dragenter', 'dragover', 'drop'])
			el.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
	});

	await expect(col.getByRole('link', { name: 'First dropped' })).toBeVisible();
	await expect(col.getByRole('link', { name: 'Second dropped' })).toBeVisible();
	const created = await calls(page, 'create_task');
	expect(created.map((c) => c.args.task)).toMatchObject([
		{ title: 'First dropped', duration: 0.5, status: 'in-progress' },
		{ title: 'Second dropped', duration: 1, status: 'in-progress' }
	]);
});

test('a column lists timed tasks by first start, then the untimed ones', async ({ page }) => {
	await openApp(page, '/today');
	// Seeded in the order Buy groceries 10:30, Morning email triage 08:00, Break 09:00.
	await expect(column(page, 'Done').locator('[data-task-id]')).toHaveText([
		/Morning email triage/,
		/Break/,
		/Buy groceries/
	]);
	await expect(column(page, 'Todo').locator('[data-task-id]').first()).toContainText(
		'Write the weekly report'
	);
});
