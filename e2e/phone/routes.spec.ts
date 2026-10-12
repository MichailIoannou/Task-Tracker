import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, openApp, pageErrors, shot } from '../helpers';

const TODAY = '2026-10-07';

const routes = [
	{ name: 'today', path: '/today' },
	{ name: 'weekly', path: '/weekly' },
	{ name: 'calendar', path: '/calendar' },
	{ name: 'stats', path: '/stats' },
	{ name: 'settings', path: '/settings' },
	{ name: 'task', path: '/task/task-notes' }
];
const sizes = [
	{ width: 390, height: 844 },
	{ width: 360, height: 740 }
];

for (const route of routes) {
	for (const size of sizes) {
		test(`${route.name} fits ${size.width}x${size.height} with the bottom bar`, async ({
			page
		}) => {
			await page.setViewportSize(size);
			await openApp(page, route.path, { today: TODAY });
			const nav = page.getByRole('navigation', { name: 'Main' });
			await expect(nav).toBeVisible();
			await expect(nav.getByRole('link')).toHaveText([
				'Daily',
				'Weekly',
				'Stats',
				'Calendar',
				'Settings'
			]);
			await expect(page.locator('main')).toBeVisible();
			// The desktop header is not there.
			await expect(page.locator('header')).toHaveCount(0);
			await expectNoHorizontalOverflow(page);
			await shot(page, `${route.name}-${size.width}x${size.height}`);
			expect(pageErrors(page)).toEqual([]);
		});
	}
}

test('today in the dark and the light theme', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	await shot(page, 'today-dark');
	await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
	await shot(page, 'today-light');
});

test('bottom nav: each destination navigates and is marked current', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	const nav = page.getByRole('navigation', { name: 'Main' });
	for (const [name, path] of [
		['Weekly', '/weekly'],
		['Calendar', '/calendar'],
		['Settings', '/settings'],
		['Daily', '/today']
	]) {
		await nav.getByRole('link', { name }).click();
		await expect(page).toHaveURL(new RegExp(path + '$'));
		await expect(nav.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
		await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
	}
});
