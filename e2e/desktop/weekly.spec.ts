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
