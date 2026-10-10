import { expect, test, type Page } from '@playwright/test';
import { BREAK_TAG_ID, seedFixture } from '../fake-backend';
import { calls, localDateKey, openApp } from '../helpers';

const column = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
/** The task card (the `group` wrapper) whose title link is `title`. */
const card = (page: Page, title: string) =>
	page.locator('.group').filter({ has: page.getByRole('link', { name: title, exact: true }) });

test('starting a task right after a short break removes the Break card', async ({ page }) => {
	await openApp(page, '/today');
	await card(page, 'Review pull requests').getByRole('button', { name: 'Start timer' }).click();
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	const breakCard = column(page, 'In Progress').getByRole('link', { name: 'Break', exact: true });
	await expect(breakCard).toBeVisible();

	await card(page, 'Write the weekly report').getByRole('button', { name: 'Start timer' }).click();
	await expect(breakCard).toHaveCount(0);
	expect(
		await page.evaluate(() =>
			window.__fake.tasks.some((t) => t.tagIds.includes('tag-break') && t.status !== 'done')
		)
	).toBe(false);
	expect((await calls(page, 'start_timer')).at(-1)!.args).toMatchObject({ taskId: 'task-1' });
});

test('a Break-tagged task in Todo is timed as a break when started', async ({ page }) => {
	const today = localDateKey();
	const fixture = seedFixture(today);
	fixture.tasks.push({
		...fixture.tasks[0],
		id: 'task-stretch',
		title: 'Stretch',
		date: today,
		status: 'todo',
		tagIds: [BREAK_TAG_ID],
		completedAt: null
	});
	await openApp(page, '/today', { fixture });
	await card(page, 'Stretch').getByRole('button', { name: 'Start timer' }).click();

	// Nothing to return to: the break runs, with no Resume button.
	await expect(card(page, 'Stretch').getByRole('button', { name: 'Start timer' })).toHaveCount(0);
	await expect(card(page, 'Stretch').getByRole('button', { name: 'Resume timer' })).toHaveCount(0);
	expect(await page.evaluate(() => window.__fake.timer?.isBreak)).toBe(true);
});
