import { expect, test } from '@playwright/test';
import { openApp } from '../helpers';

test('Daily: previous / next day buttons step the day and hide the day tracking', async ({
	page
}) => {
	await openApp(page, '/today');
	const start = page.getByRole('button', { name: /^(Start|Stop) day$/ });
	const heading = page.getByRole('heading', { level: 1 });
	const todayText = await heading.innerText();
	await expect(start).toBeVisible();
	await expect(page.getByRole('button', { name: 'Today', exact: true })).toHaveCount(0);

	await page.getByRole('button', { name: 'Previous day' }).click();
	await expect(heading).not.toHaveText(todayText);
	await expect(start).toHaveCount(0);

	await page.getByRole('button', { name: 'Today', exact: true }).click();
	await expect(heading).toHaveText(todayText);
	await expect(start).toBeVisible();

	await page.getByRole('button', { name: 'Next day' }).click();
	await expect(start).toHaveCount(0);
});
