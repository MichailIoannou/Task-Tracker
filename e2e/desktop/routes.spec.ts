import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, openApp, pageErrors, shot, TODAY_HEADING } from '../helpers';

// Known console noise to ignore: none so far. Add entries here with a reason.
const ALLOWED_ERRORS: RegExp[] = [];

const routes = [
	{
		name: 'calendar',
		path: '/calendar',
		landmark: (p: import('@playwright/test').Page) => p.getByRole('heading', { level: 2 })
	},
	{
		name: 'weekly',
		path: '/weekly',
		landmark: (p: import('@playwright/test').Page) => p.getByRole('heading', { level: 1 })
	},
	{
		name: 'today',
		path: '/today',
		landmark: (p: import('@playwright/test').Page) =>
			p.getByRole('heading', { level: 1, name: TODAY_HEADING })
	},
	{
		name: 'settings',
		path: '/settings',
		landmark: (p: import('@playwright/test').Page) =>
			p.getByRole('heading', { level: 1, name: 'Settings' })
	},
	{
		name: 'task',
		path: '/task/task-notes',
		landmark: (p: import('@playwright/test').Page) => p.getByRole('textbox', { name: 'Title' })
	}
];

for (const route of routes) {
	test.describe(route.name, () => {
		test('renders its landmarks without overflow at 1280x800 and 640x480', async ({ page }) => {
			await openApp(page, route.path);
			await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
			await expect(page.locator('main')).toBeVisible();
			await expect(route.landmark(page).first()).toBeVisible();

			await expectNoHorizontalOverflow(page);
			await shot(page, `${route.name}-1280x800`);

			await page.setViewportSize({ width: 640, height: 480 });
			await expect(route.landmark(page).first()).toBeVisible();
			await expectNoHorizontalOverflow(page);
			await shot(page, `${route.name}-640x480`);

			expect(pageErrors(page).filter((e) => !ALLOWED_ERRORS.some((re) => re.test(e)))).toEqual([]);
		});
	});
}
