import { expect, test } from '@playwright/test';
import { openApp, pageErrors } from '../helpers';
import { emptyFixture } from '../fake-backend';

const TODAY = '2026-10-07';

test('Stats shows the week, switches to month and moves between periods', async ({ page }) => {
	await openApp(page, '/stats', { today: TODAY });
	await expect(page.getByRole('heading', { level: 1 })).toContainText(/5 Oct|Oct 5/);
	await expect(page.getByTestId('stats-summary')).toContainText('Tracked');
	await expect(page.getByTestId('stats-day')).toHaveCount(7);
	await expect(page.getByTestId('stats-tag').first()).toBeVisible();

	const goCurrent = page.getByRole('button', { name: 'Go To Current' });
	await expect(goCurrent).toBeDisabled();
	await page.getByRole('button', { name: 'Previous week' }).click();
	await expect(goCurrent).toBeEnabled();
	await expect(page.getByText('Nothing tracked in this period.')).toBeVisible();
	await goCurrent.click();
	await expect(goCurrent).toBeDisabled();

	await page.getByRole('button', { name: 'month', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('October');
	await expect(page.getByTestId('stats-day')).toHaveCount(31);
	await page.getByRole('button', { name: 'Next month' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('November');
	await expect(page.getByTestId('stats-day')).toHaveCount(0);
	expect(pageErrors(page)).toEqual([]);
});

test('Stats shows an empty message with no data', async ({ page }) => {
	await openApp(page, '/stats', { today: TODAY, fixture: emptyFixture() });
	await expect(page.getByText('Nothing tracked in this period.')).toBeVisible();
});

test('Stats has a tab in the main navigation', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Stats' }).click();
	await expect(page).toHaveURL(/\/stats$/);
});
