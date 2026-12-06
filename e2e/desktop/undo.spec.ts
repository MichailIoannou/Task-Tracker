import { expect, test } from '@playwright/test';
import { calls, column, openApp } from '../helpers';

test('undo / redo: Ctrl+Z takes a new card away, Ctrl+Y brings it back', async ({ page }) => {
	await openApp(page, '/today');
	const col = column(page, 'Todo');
	await col.getByRole('button', { name: 'New Task' }).click();
	await col.getByRole('textbox', { name: 'Title' }).fill('Undo me');
	await page.keyboard.press('Enter');
	const card = col.getByRole('link', { name: 'Undo me' });
	await expect(card).toBeVisible();

	// Away from the title field, so the app's undo applies rather than the browser's text undo.
	await page.getByRole('heading', { level: 1 }).click();
	await page.keyboard.press('Control+z');
	await expect(card).toHaveCount(0);
	await page.keyboard.press('Control+y');
	await expect(card).toBeVisible();
	expect((await calls(page, 'undo')).length).toBe(1);
	expect((await calls(page, 'redo')).length).toBe(1);
});
