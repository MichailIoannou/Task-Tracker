import { expect, test } from '@playwright/test';
import { calls, expectNoHorizontalOverflow, openApp, shot } from '../helpers';

const TODAY = '2026-10-07';
const strip = (page: import('@playwright/test').Page) =>
	page.getByRole('list', { name: /^Timeline of/ });

test('Today has a read-only timeline strip: no handles, no zoom, blocks open their task', async ({
	page
}) => {
	await openApp(page, '/today', { today: TODAY });
	const list = strip(page);
	await expect(list).toBeVisible();
	const blocks = list.getByRole('link');
	expect(await blocks.count()).toBeGreaterThan(2);
	await expect(page.getByRole('separator')).toHaveCount(0);
	await expect(page.getByRole('button', { name: /Zoom|Fit the day/ })).toHaveCount(0);
	// Each block names itself in full for assistive tech (no tooltips on touch).
	await expect(blocks.first()).toHaveAttribute('aria-label', /\d\d:\d\d.\d\d:\d\d/);
	await expectNoHorizontalOverflow(page);
	await shot(page, 'today-timeline');

	await blocks.first().click();
	await expect(page).toHaveURL(/\/task\//);
});

test('a long press on the strip does not start a card drag', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	const box = (await strip(page).boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.waitForTimeout(600);
	await expect(page.locator('[data-drop-target]:not([role=tab])')).toHaveCount(0);
	await page.mouse.up();
	expect(await calls(page, 'update_task')).toHaveLength(0);
	expect(await calls(page, 'move_stretch')).toHaveLength(0);
});
