import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, openApp, shot } from '../helpers';

const TODAY = '2026-10-07'; // a Wednesday

test('weekly: the strip picks the day shown below it', async ({ page }) => {
	await openApp(page, '/weekly', { today: TODAY });
	const strip = page.getByRole('group', { name: 'Day of the week' });
	await expect(strip.getByRole('button', { name: /Wednesday/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.getByRole('link', { name: 'Write the weekly report' })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Review pull requests' })).toBeVisible();

	// The seed puts "Team sync" on the Tuesday and "Dentist" on the Thursday.
	await strip.getByRole('button', { name: /Tuesday/ }).click();
	await expect(page.getByRole('link', { name: 'Team sync' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Review pull requests' })).toHaveCount(0);
	await strip.getByRole('button', { name: /Thursday/ }).click();
	await expect(page.getByRole('link', { name: 'Dentist' })).toBeVisible();
	await expectNoHorizontalOverflow(page);
	await shot(page, 'weekly-thursday');

	await page.getByRole('button', { name: 'Previous week' }).click();
	await expect(page.getByRole('button', { name: 'Go To Current' })).toBeEnabled();
	await page.getByRole('button', { name: 'Go To Current' }).click();
	await expect(strip.getByRole('button', { name: /Wednesday/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.getByText('Tasks Done').first()).toBeVisible();
});

test('calendar: tapping a date shows its tasks below the grid', async ({ page }) => {
	await openApp(page, '/calendar', { today: TODAY });
	await expect(page.getByRole('link', { name: 'Review pull requests' })).toBeVisible();
	await page.getByRole('button', { name: /Thursday,? (8 October|October 8),? 2026/ }).click();
	await expect(page.getByRole('link', { name: 'Dentist' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Review pull requests' })).toHaveCount(0);
	await expect(
		page.getByRole('heading', { level: 2, name: /Thursday,? (8 October|October 8)/ })
	).toBeVisible();
	await expectNoHorizontalOverflow(page);
	await shot(page, 'calendar-thursday');
});

test('calendar: month cells are at least 44x44', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await openApp(page, '/calendar', { today: TODAY });
	const box = await page
		.getByRole('button', { name: /Thursday,? (8 October|October 8),? 2026/ })
		.boundingBox();
	expect(box!.width).toBeGreaterThanOrEqual(43.5);
	expect(box!.height).toBeGreaterThanOrEqual(43.5);
});
