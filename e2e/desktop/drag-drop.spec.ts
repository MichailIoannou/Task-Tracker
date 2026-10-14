import { expect, test } from '@playwright/test';
import { calls, column, emitTick, openApp } from '../helpers';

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

test('a drag whose drop and dragend never reach the page does not leave its ball behind', async ({
	page
}) => {
	await openApp(page, '/today');
	const card = column(page, 'Todo').locator('[data-task-id]', { hasText: 'Review pull requests' });
	const id = (await card.getAttribute('data-task-id'))!;
	const balls = page.locator('body > div[aria-hidden="true"][style*="clip-path"]');
	// Only the dragstart: WebKitGTK lost the rest of a drag of the running task (its card re-renders on every tick).
	const box = (await card.boundingBox())!;
	await card.evaluate(
		(el, at) =>
			el.dispatchEvent(
				new DragEvent('dragstart', {
					dataTransfer: new DataTransfer(),
					bubbles: true,
					clientX: at.x,
					clientY: at.y
				})
			),
		{ x: box.x + 20, y: box.y + 10 }
	);
	await emitTick(page, { taskId: id, elapsedSecs: 60, plannedSecs: 1800 });
	await expect(balls).toHaveCount(1);
	await expect(card).toHaveAttribute('data-drag-source', '');

	// The next pointer move with no button down shows the drag is over.
	await page.mouse.move(box.x + 200, box.y + 200);
	await expect(balls).toHaveCount(0);
	await expect(card).not.toHaveAttribute('data-drag-source');

	// A real drag afterwards still works and ends clean.
	await card.dragTo(column(page, 'Done').getByRole('button', { name: 'New Task' }));
	await expect(
		column(page, 'Done').locator('[data-task-id]', { hasText: 'Review pull requests' })
	).toBeVisible();
	await expect(balls).toHaveCount(0);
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
	// Seeded in the order Buy groceries 10:30, Morning email triage 08:00, Break 09:00 (the Break is not listed).
	await expect(column(page, 'Done').locator('[data-task-id]')).toHaveText([
		/Morning email triage/,
		/Buy groceries/
	]);
	await expect(column(page, 'Todo').locator('[data-task-id]').first()).toContainText(
		'Write the weekly report'
	);
});
