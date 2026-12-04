import { expect, test } from '@playwright/test';
import { openApp, pageErrors } from '../helpers';

// A Wednesday; the seed tracks time only on today, the other days' tasks have none.
const TODAY = '2026-10-14';
const DAY_NAME = /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day/;

test('Weekly statistics show hours by tag per day, lined up with the day columns', async ({
	page
}) => {
	await openApp(page, '/weekly', { today: TODAY });

	// The full day columns of the first page (not a folded empty weekend day, whose cell in the row
	// below is an empty strip), measured before moving to the statistics.
	const columns = page
		.getByRole('region', { name: DAY_NAME })
		.and(page.locator(':not([data-testid="folded-day"])'));
	await expect(columns.first()).toBeVisible();
	const count = await columns.count();
	const columnBoxes = await Promise.all(
		Array.from({ length: count }, (_, i) => columns.nth(i).boundingBox())
	);

	await page.getByRole('button', { name: 'Show Statistics' }).click();
	const row = page.getByRole('region', { name: 'Hours by tag per day' });
	await expect(row).toBeVisible();
	const cells = row.getByTestId('day-tag-stats');
	await expect(cells).toHaveCount(count);

	// Today: Learning 1:15, Work 0:45 + 0:15, Home 0:30; the Break is left out.
	const today = row.getByRole('region', { name: /^Wednesday/ });
	await expect(today.locator('header')).toContainText(/Oct 14|14 Oct/);
	await expect(today.locator('header')).toContainText('2:45');
	await expect(today.getByTestId('day-tag-row')).toHaveText([
		/Learning\s*1:15/,
		/Work\s*1:00/,
		/Home\s*0:30/
	]);
	await expect(today).not.toContainText('Break');
	// Another shown day has tasks but nothing tracked.
	await expect(row.getByRole('region', { name: /^Monday/ })).toContainText('No time');

	// Same left edge and width as the day column above it (the pages slide, so wait until settled).
	for (let i = 0; i < count; i++) {
		const column = columnBoxes[i]!;
		await expect
			.poll(async () => {
				const box = (await cells.nth(i).boundingBox())!;
				return Math.max(Math.abs(box.x - column.x), Math.abs(box.width - column.width));
			})
			.toBeLessThan(2);
	}
	expect(pageErrors(page)).toEqual([]);
});

test('Calendar statistics have no per-day row', async ({ page }) => {
	await openApp(page, '/calendar', { today: TODAY });
	await page.getByRole('button', { name: 'Show Statistics' }).click();
	await expect(page.getByText('Hours by tag', { exact: true })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Hours by tag per day' })).toHaveCount(0);
});
