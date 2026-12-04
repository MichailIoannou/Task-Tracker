import { expect, test } from '@playwright/test';
import { calls, openApp } from '../helpers';

test('description: Markdown is shown formatted', async ({ page }) => {
	await openApp(page, '/task/task-notes');
	const editor = page.getByRole('textbox', { name: 'Description' });
	await expect(editor.getByRole('heading', { name: 'Plan' })).toBeVisible();
	await expect(editor.getByRole('listitem').first()).toHaveText('first point');
	await expect(editor.locator('strong')).toHaveText('bold');
});

test('description: typing and blurring saves it', async ({ page }) => {
	await openApp(page, '/task/task-notes');
	const editor = page.getByRole('textbox', { name: 'Description' });
	await editor.getByText('A closing paragraph.').click();
	await page.keyboard.press('End');
	await page.keyboard.type(' Typed addition');
	await page.getByRole('textbox', { name: 'Title' }).focus();

	await expect.poll(async () => (await calls(page, 'update_task')).length).toBeGreaterThan(0);
	const updates = await calls(page, 'update_task');
	expect((updates.at(-1)!.args.task as { description: string }).description).toContain(
		'Typed addition'
	);
});

test('description: an untouched task is not saved', async ({ page }) => {
	await openApp(page, '/task/task-notes');
	const editor = page.getByRole('textbox', { name: 'Description' });
	await editor.getByText('A closing paragraph.').click();
	await page.getByRole('textbox', { name: 'Title' }).focus();
	// Longer than the editor's save delay (1 s).
	await page.waitForTimeout(1500);
	expect(await calls(page, 'update_task')).toHaveLength(0);
});

test('description: the formatting toolbar shows only while the editor is focused', async ({
	page
}) => {
	await openApp(page, '/task/task-notes');
	const toolbar = page.getByRole('toolbar', { name: 'Formatting' });
	await expect(toolbar).toBeHidden();
	await page
		.getByRole('textbox', { name: 'Description' })
		.getByText('A closing paragraph.')
		.click();
	await expect(toolbar).toBeVisible();
	await expect(toolbar.getByRole('button', { name: 'Bold' })).toHaveAttribute(
		'aria-pressed',
		'false'
	);
	// Pointer away and focus elsewhere.
	await page.mouse.move(0, 0);
	await page.getByRole('textbox', { name: 'Title' }).focus();
	await expect(toolbar).toBeHidden();
});

test('tracked: the stretches are listed by day with a total', async ({ page }) => {
	await openApp(page, '/task/task-notes');
	const tracked = page.getByRole('region', { name: 'Tracked' });
	await expect(tracked.getByRole('listitem')).toHaveText([
		/08:15–09:00 \(0:45\)/,
		/09:15–09:45 \(0:30\)/
	]);
	await expect(tracked).toContainText('1:15');
});

test('tracked: a task that was never timed shows nothing', async ({ page }) => {
	await openApp(page, '/today');
	await page.getByRole('link', { name: 'Review pull requests' }).click();
	await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Review pull requests');
	await expect(page.getByRole('region', { name: 'Tracked' })).toHaveCount(0);
});

test('Delete sits at the foot of the page, away from Start timer, and asks first', async ({
	page
}) => {
	await openApp(page, '/task/task-notes');
	await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
	const remove = page.getByRole('button', { name: 'Delete task' });
	const start = (await page.getByRole('button', { name: 'Start timer' }).boundingBox())!;
	const editor = (await page.getByRole('textbox', { name: 'Description' }).boundingBox())!;
	const box = (await remove.boundingBox())!;
	expect(box.y).toBeGreaterThan(start.y + 200);
	expect(box.y).toBeGreaterThan(editor.y);

	await remove.click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect.poll(async () => (await calls(page, 'delete_task')).length).toBe(1);
});
