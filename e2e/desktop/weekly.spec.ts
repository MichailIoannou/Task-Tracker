import { expect, test } from '@playwright/test';
import { openApp } from '../helpers';

test('Go To Current is disabled on the current week and enabled on another', async ({ page }) => {
	await openApp(page, '/weekly');
	const goCurrent = page.getByRole('button', { name: 'Go To Current' });
	await expect(goCurrent).toBeDisabled();
	await page.getByRole('button', { name: 'Previous week' }).click();
	await expect(goCurrent).toBeEnabled();
	await goCurrent.click();
	await expect(goCurrent).toBeDisabled();
});

for (const { route, down, back: backName } of [
	{ route: '/weekly', down: 'Show statistics', back: 'Show days' },
	{ route: '/calendar', down: 'Show month summary', back: 'Show calendar' }
]) {
	test(`${route}: the back button shows on the second page and returns to the first`, async ({
		page
	}) => {
		await openApp(page, route);
		const back = page.getByRole('button', { name: backName });
		await expect(back).toHaveCount(0);
		await page.getByRole('button', { name: down }).click();
		await expect(back).toBeVisible();
		await back.click();
		await expect(back).toHaveCount(0);
	});
}
