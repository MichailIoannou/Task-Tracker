import { expect, test } from '@playwright/test';
import { openApp, timelineStrip } from '../helpers';

test.use({ viewport: { width: 1280, height: 800 } });

test('right-clicking a block opens a menu with Open, Rename and Delete', async ({ page }) => {
	await openApp(page, '/today');
	const block = timelineStrip(page).getByRole('link', { name: /^Buy groceries · / });
	await block.click({ button: 'right' });
	const menu = page.getByRole('menu');
	await expect(menu.getByRole('menuitem')).toHaveText(['Open', 'Rename', 'Delete']);
	// A right press starts no drag.
	await expect(page.getByTestId('timeline-drag-label')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(menu).toHaveCount(0);
	await expect(block).toBeFocused();
	await expect(page).toHaveURL(/\/today/);
});

test('Open goes to the task page', async ({ page }) => {
	await openApp(page, '/today');
	await timelineStrip(page).getByRole('link', { name: /^Buy groceries · / }).click({ button: 'right' });
	await page.getByRole('menuitem', { name: 'Open' }).click();
	await expect(page.getByLabel('Task', { exact: true })).toBeVisible();
});

test('Rename changes the title, Escape cancels and an empty title is refused', async ({ page }) => {
	await openApp(page, '/today');
	const block = () => timelineStrip(page).getByRole('link', { name: /^Buy groceries · / });
	await block().click({ button: 'right' });
	await page.getByRole('menuitem', { name: 'Rename' }).click();
	const input = page.getByRole('textbox', { name: 'Title' });
	await expect(input).toHaveValue('Buy groceries');
	await expect(input).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(input).toHaveCount(0);

	await block().click({ button: 'right' });
	await page.getByRole('menuitem', { name: 'Rename' }).click();
	await input.fill('   ');
	await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
	await input.press('Enter');
	await expect(input).toBeVisible();
	await input.fill('Buy bread');
	await input.press('Enter');
	await expect(timelineStrip(page).getByRole('link', { name: /^Buy bread · / })).toBeVisible();
	await expect(timelineStrip(page).getByRole('link', { name: /^Buy groceries · / })).toHaveCount(0);
});

test('Delete on a block removes only that block', async ({ page }) => {
	await openApp(page, '/today');
	const block = timelineStrip(page).getByRole('link', { name: /^Buy groceries · / });
	await block.click({ button: 'right' });
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await expect(block).toHaveCount(0);
});

test('a task of a status column has the menu too; Delete asks first and removes the task', async ({
	page
}) => {
	await openApp(page, '/today');
	const item = page.getByRole('listitem').filter({ hasText: 'Buy groceries' }).first();
	await item.click({ button: 'right' });
	await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Open', 'Rename', 'Delete']);
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await expect(page.getByRole('dialog')).toContainText('Delete “Buy groceries”?');
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('listitem').filter({ hasText: 'Buy groceries' })).toHaveCount(0);
});

test('a right-click on empty strip space opens no menu, a block still does', async ({ page }) => {
	await openApp(page, '/today');
	const list = timelineStrip(page);
	const box = (await list.boundingBox())!;
	// The top-right corner of the list, right of the last block: the list itself must be the target.
	const point = { x: box.x + box.width - 4, y: box.y + 4 };
	expect(await list.evaluate((el, p) => document.elementFromPoint(p.x, p.y) === el, point)).toBe(true);
	await list.click({ button: 'right', position: { x: box.width - 4, y: 4 } });
	// Give a menu time to appear, so that its absence means something.
	await page.waitForTimeout(150);
	await expect(page.getByRole('menu')).toHaveCount(0);
	await list.getByRole('link', { name: /^Buy groceries · / }).click({ button: 'right' });
	await expect(page.getByRole('menu')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('menu')).toHaveCount(0);
});

test('Renaming onto another task of the day asks to merge: No keeps both, Yes merges', async ({ page }) => {
	await openApp(page, '/today');
	const rename = async () => {
		await timelineStrip(page).getByRole('link', { name: /^Buy groceries · / }).first().click({ button: 'right' });
		await page.getByRole('menuitem', { name: 'Rename' }).click();
		const input = page.getByRole('textbox', { name: 'Title' });
		await input.fill('morning email TRIAGE');
		await input.press('Enter');
	};
	await rename();
	await expect(page.getByRole('dialog', { name: /Merge with/ })).toBeVisible();
	await page.getByRole('button', { name: 'No', exact: true }).click();
	await expect(timelineStrip(page).getByRole('link', { name: /^Buy groceries · / }).first()).toBeVisible();

	await rename();
	await page.getByRole('button', { name: 'Yes, merge' }).click();
	await expect(timelineStrip(page).getByRole('link', { name: /^Buy groceries · / })).toHaveCount(0);
	await expect(timelineStrip(page).getByRole('link', { name: /^morning email TRIAGE · / }).first()).toBeVisible();
});
