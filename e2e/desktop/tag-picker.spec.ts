import { expect, test } from '@playwright/test';
import { calls, openApp } from '../helpers';

test('tag picker: typing filters, Enter selects the first match', async ({ page }) => {
	await openApp(page, '/task/task-notes');
	const field = page.getByRole('textbox', { name: 'Tags' });
	await expect(field).toHaveAttribute('placeholder', 'Search...');
	await field.fill('ho');
	await expect(page.getByText('Press enter to select')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Home' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Work' })).toHaveCount(0);
	await page.keyboard.press('Enter');

	await expect.poll(async () => (await calls(page, 'update_task')).length).toBeGreaterThan(0);
	const task = (await calls(page, 'update_task')).at(-1)!.args.task as { tagIds: string[] };
	expect(task.tagIds).toContain('tag-home');
	await expect(field).toHaveValue('');
});

test('tag picker: an unknown name offers New <pill> and Enter creates it', async ({ page }) => {
	await openApp(page, '/task/task-notes');
	const field = page.getByRole('textbox', { name: 'Tags' });
	await field.fill('Studying');
	await expect(page.getByText('Press enter to create')).toBeVisible();
	await expect(page.getByRole('button', { name: 'New Studying' })).toBeVisible();
	await page.keyboard.press('Enter');

	await expect.poll(async () => (await calls(page, 'create_tag')).length).toBe(1);
	expect((await calls(page, 'create_tag'))[0].args.name).toBe('Studying');
	await expect.poll(async () => (await calls(page, 'update_task')).length).toBeGreaterThan(0);
	const task = (await calls(page, 'update_task')).at(-1)!.args.task as { tagIds: string[] };
	expect(task.tagIds).toHaveLength(2);
});
