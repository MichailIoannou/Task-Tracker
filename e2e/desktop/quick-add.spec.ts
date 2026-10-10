import { expect, test } from '@playwright/test';
import { calls, openApp } from '../helpers';

const column = (page: import('@playwright/test').Page, name: string) =>
	page.getByRole('region', { name, exact: true });

test('quick add: Enter creates the card in that column', async ({ page }) => {
	await openApp(page, '/today');
	const col = column(page, 'In Progress');
	await col.getByRole('button', { name: 'New Task' }).click();
	await col.getByRole('textbox', { name: 'Title' }).fill('Brand new task');
	await page.keyboard.press('Enter');

	await expect(col.getByRole('link', { name: 'Brand new task' })).toBeVisible();
	const created = await calls(page, 'create_task');
	expect(created).toHaveLength(1);
	expect((created[0].args.task as { status: string; title: string }).status).toBe('in-progress');
});

test('quick add: clicking outside saves a typed title', async ({ page }) => {
	await openApp(page, '/today');
	const col = column(page, 'Done');
	await col.getByRole('button', { name: 'New Task' }).click();
	await col.getByRole('textbox', { name: 'Title' }).fill('Saved by clicking away');
	await page.getByRole('heading', { level: 1 }).click();

	await expect(col.getByRole('link', { name: 'Saved by clicking away' })).toBeVisible();
	expect(await calls(page, 'create_task')).toHaveLength(1);
});

test('quick add: clicking outside an empty editor creates nothing', async ({ page }) => {
	await openApp(page, '/today');
	const col = column(page, 'Todo');
	await col.getByRole('button', { name: 'New Task' }).click();
	await expect(col.getByRole('textbox', { name: 'Title' })).toBeVisible();
	await page.getByRole('heading', { level: 1 }).click();

	await expect(col.getByRole('textbox', { name: 'Title' })).toHaveCount(0);
	expect(await calls(page, 'create_task')).toHaveLength(0);
});
