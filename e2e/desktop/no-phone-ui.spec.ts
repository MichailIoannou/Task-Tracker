import { expect, test } from '@playwright/test';
import { openApp } from '../helpers';

test('the phone-only bottom bar and sheet are absent on the desktop', async ({ page }) => {
	await openApp(page, '/today');
	await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(1);
	await expect(page.locator('nav.fixed')).toHaveCount(0);
	await expect(page.getByRole('tab')).toHaveCount(0);
	await expect(page.getByRole('button', { name: /Move or delete/ })).toHaveCount(0);
});
