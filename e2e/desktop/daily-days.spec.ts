import { expect, test } from '@playwright/test';
import { calls, openApp, taskCard } from '../helpers';

test('Daily: the header shows the running task with its progress bar, and its dot pauses', async ({
	page
}) => {
	await openApp(page, '/today');
	await taskCard(page, 'Review pull requests').getByRole('button', { name: 'Start timer' }).click();

	// The row of the heading: the date group (day, date, "Started at"), then the current task (CurrentTimer).
	const header = page.getByRole('heading', { level: 1 }).locator('xpath=../..');
	await expect(header.getByLabel('Current task title')).toHaveValue('Review pull requests');
	await expect(header.getByRole('progressbar')).toBeVisible();

	// "Started at" sits right next to the date, inside the same group.
	const group = page.getByRole('heading', { level: 1 }).locator('xpath=..');
	const dateBox = await page.getByRole('heading', { level: 1 }).boundingBox();
	const startedBox = await group.getByText(/^Started at/).boundingBox();
	expect(startedBox!.x - (dateBox!.x + dateBox!.width)).toBeLessThan(24);

	await header.getByRole('button', { name: 'Pause timer' }).click();
	expect(await calls(page, 'pause_timer')).toHaveLength(1);
});

test('Daily: the date group hugs its content and the current task sits 16px after it', async ({
	page
}) => {
	await openApp(page, '/today');
	await taskCard(page, 'Review pull requests').getByRole('button', { name: 'Start timer' }).click();
	const dateGroup = page.getByTestId('date-group');
	await expect(page.getByLabel('Current task title')).toHaveValue('Review pull requests');
	const dateBox = (await dateGroup.boundingBox())!;
	const timerBox = (await dateGroup.locator('xpath=following-sibling::*[1]').boundingBox())!;
	expect(dateBox.width).toBeLessThan(28 * 16 - 40);
	expect(Math.abs(timerBox.x - (dateBox.x + dateBox.width) - 16)).toBeLessThan(2);
});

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
