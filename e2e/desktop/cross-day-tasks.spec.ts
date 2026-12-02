import { expect, test, type Page } from '@playwright/test';
import { calls, column, fakeTask, localDateKey, openApp } from '../helpers';
import { emptyFixture, type Fixture } from '../fake-backend';
import { addDays } from '../../src/lib/dates';
import type { Task } from '../../src/lib/types';

const today = localDateKey();
const d1 = addDays(today, -3);
const d2 = addDays(today, -2);
const d3 = addDays(today, -1);

function fixture(): Fixture {
	const f = emptyFixture();
	f.tags.push(
		{ id: 'tag-work', name: 'Work', color: 'nord10', track: true },
		{ id: 'tag-ops', name: 'Ops', color: 'nord12', track: true }
	);
	const stamp = `${today}T09:00:00.000Z`;
	const task = (
		id: string,
		title: string,
		date: string | null,
		mins: number,
		tagIds: string[] = []
	): Task => ({
		id,
		title,
		date,
		duration: mins / 60,
		status: 'done',
		tagIds,
		description: '',
		customProperties: [],
		completedAt: stamp,
		createdAt: stamp,
		updatedAt: stamp,
		tracked: mins > 0,
		trackedSecs: mins * 60,
		stretches: []
	});
	f.tasks.push(
		task('s1', 'Standup', d1, 15, ['tag-work']),
		task('s2', 'standup', d2, 10),
		task('s3', 'Standup', d3, 20, ['tag-work']),
		task('ds2', 'Daily standup', d2, 5),
		task('old', 'Old project', d1, 60),
		task('typo', 'Stadnup', d3, 30)
	);
	return f;
}

const open = (page: Page, path = '/tasks') => openApp(page, path, { fixture: fixture(), today });
const names = (page: Page) => page.getByRole('region', { name: 'Task names' });
const selected = (page: Page) => page.getByRole('region', { name: 'Selected task' });
const titlesOf = (page: Page) =>
	page.evaluate(() => window.__fake.tasks.map((t) => `${t.id}:${t.title}`));

test('the header opens the Tasks view, which groups same-named tasks across days', async ({
	page
}) => {
	await open(page, '/today');
	await page.getByRole('link', { name: 'Manage tasks' }).click();
	await expect(page).toHaveURL(/\/tasks/);
	const list = names(page);
	await expect(list.getByRole('listitem')).toHaveCount(4);
	await list.getByRole('button', { name: /^Standup/ }).click();
	await expect(page).toHaveURL(/task=standup/);
	const usage = selected(page).getByTestId('task-usage');
	await expect(usage).toContainText(/Days used\s*3/);
	await expect(usage).toContainText(/Tracked\s*0:45/);
	await expect(selected(page).getByRole('listitem')).toHaveCount(3);
});

test('renaming everywhere into an existing name asks, then merges the shared day', async ({
	page
}) => {
	await open(page, '/tasks?task=standup');
	const view = selected(page);
	await view.getByRole('textbox', { name: 'Task name' }).fill('Daily standup');
	await view.getByRole('button', { name: 'Rename everywhere' }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText('Merge with “Daily standup”?');
	await expect(dialog).toContainText('One day has both');
	await dialog.getByRole('button', { name: 'Rename and merge' }).click();

	await expect(page).toHaveURL(/task=daily(\+|%20)standup/);
	await expect
		.poll(() => titlesOf(page))
		.toEqual([
			's1:Daily standup',
			's2:Daily standup',
			's3:Daily standup',
			'old:Old project',
			'typo:Stadnup'
		]);
	expect((await fakeTask(page, 's2')).trackedSecs).toBe(15 * 60);
	await expect(view.getByRole('listitem')).toHaveCount(3);
});

test('a tag is added to and removed from every day', async ({ page }) => {
	await open(page, '/tasks?task=standup');
	const view = selected(page);
	await view.getByRole('button', { name: 'Add a tag to every day' }).click();
	await page.getByRole('option', { name: 'Ops' }).click();
	await expect.poll(async () => (await fakeTask(page, 's2')).tagIds).toContain('tag-ops');
	expect((await fakeTask(page, 's1')).tagIds).toContain('tag-ops');
	await view.getByRole('button', { name: 'Remove tag Work from every day' }).click();
	await expect.poll(async () => (await fakeTask(page, 's1')).tagIds).toEqual(['tag-ops']);
	expect((await fakeTask(page, 's3')).tagIds).toEqual(['tag-ops']);
	expect((await fakeTask(page, 'ds2')).tagIds).toEqual([]);
});

test('a hidden task leaves the list and the new-task suggestions', async ({ page }) => {
	await open(page, '/tasks?task=old+project');
	await selected(page).getByRole('button', { name: 'Hide from suggestions' }).click();
	await expect.poll(() => page.evaluate(() => window.__fake.hiddenTitles)).toEqual(['old project']);
	await expect(names(page).getByRole('button', { name: /^Old project/ })).toHaveCount(0);
	await names(page).getByRole('switch', { name: 'Show hidden' }).click();
	await expect(names(page).getByRole('button', { name: /^Old project/ })).toBeVisible();
	await expect(
		selected(page).getByRole('button', { name: 'Hidden from suggestions' })
	).toHaveAttribute('aria-pressed', 'true');

	// In-app navigation: a reload would start the fake backend again from the fixture.
	await page.getByRole('link', { name: 'Daily' }).click();
	const col = column(page, 'Todo');
	await col.getByRole('button', { name: 'New Task' }).click();
	await col.getByRole('textbox', { name: 'Title' }).fill('o');
	await expect(col.getByRole('option')).toHaveCount(0);
	await col.getByRole('textbox', { name: 'Title' }).fill('sta');
	await expect(col.getByRole('option').first()).toBeVisible();
});

test('chosen days are split off under a new name', async ({ page }) => {
	await open(page, '/tasks?task=standup');
	const view = selected(page);
	await view.getByRole('checkbox').nth(1).check();
	await expect(view.getByText('1 day chosen')).toBeVisible();
	await view.getByRole('button', { name: 'Split off as a new task…' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('textbox', { name: 'New name' }).fill('Standup (client)');
	await dialog.getByRole('button', { name: 'Split off' }).click();
	// The days are listed newest first: the second is d2.
	await expect.poll(async () => (await fakeTask(page, 's2')).title).toBe('Standup (client)');
	expect((await fakeTask(page, 's1')).title).toBe('Standup');
	await expect(view.getByRole('listitem')).toHaveCount(2);
});

test('a duplicate under another name is merged into the task', async ({ page }) => {
	await open(page, '/tasks?task=stadnup');
	await selected(page).getByRole('button', { name: 'Merge into another task' }).click();
	await page.getByRole('option', { name: 'Standup', exact: true }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText('Merge “Stadnup” into “Standup”?');
	await dialog.getByRole('button', { name: 'Merge' }).click();
	await expect(page).toHaveURL(/task=standup$/);
	// d3 had both: one task is left, with both times.
	await expect
		.poll(() => page.evaluate(() => window.__fake.tasks.some((t) => t.id === 'typo')))
		.toBe(false);
	expect((await fakeTask(page, 's3')).trackedSecs).toBe(50 * 60);
});

test('each day has its own notes', async ({ page }) => {
	await open(page, '/tasks?task=standup');
	const view = selected(page);
	await view
		.getByRole('button', { name: /^Notes of/ })
		.first()
		.click();
	const editor = view.getByRole('textbox', { name: /^Notes of/ });
	await editor.click();
	await page.keyboard.type('Talked about the release');
	await view.getByRole('textbox', { name: 'Task name' }).focus();
	await expect
		.poll(async () => (await fakeTask(page, 's3')).description)
		.toContain('Talked about the release');
	expect((await fakeTask(page, 's1')).description).toBe('');
	const updates = await calls(page, 'update_task');
	expect(updates.every((u) => (u.args.task as Task).id === 's3')).toBe(true);
});

test('the task page links to the task across days', async ({ page }) => {
	await open(page, '/task/s1');
	await page.getByRole('link', { name: /Used on 3 days/ }).click();
	await expect(page).toHaveURL(/\/tasks\?task=standup/);
	await expect(selected(page).getByTestId('task-usage')).toContainText(/Days used\s*3/);
});

test('chosen days are moved into another task', async ({ page }) => {
	await open(page, '/tasks?task=standup');
	const view = selected(page);
	// Newest first: d3 (s3), d2 (s2), d1 (s1). d2 already has "Daily standup".
	await view.getByRole('checkbox').nth(1).check();
	await view.getByRole('button', { name: 'Move to another task…' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('button', { name: 'Move to' }).click();
	await page.getByRole('option', { name: 'Daily standup' }).click();
	await expect(dialog).toContainText('One day has both');
	await dialog.getByRole('button', { name: 'Move', exact: true }).click();
	await expect
		.poll(() =>
			page.evaluate(
				(day) => window.__fake.tasks.filter((t) => t.date === day).map((t) => t.title),
				d2
			)
		)
		.toEqual(['Daily standup']);
	await expect(view.getByRole('listitem')).toHaveCount(2);
});

test('a likely duplicate is flagged and merged in one click, or dismissed', async ({ page }) => {
	await open(page, '/tasks?task=stadnup');
	await expect(
		names(page)
			.getByRole('button', { name: /^Stadnup/ })
			.getByLabel('Possible duplicate')
	).toBeVisible();
	const view = selected(page);
	await expect(view).toContainText('Looks like a duplicate of “Standup”');
	await view.getByRole('button', { name: 'Merge into “Standup”' }).click();
	await expect(page.getByRole('dialog')).toContainText('Merge “Stadnup” into “Standup”?');
	await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

	await names(page)
		.getByRole('button', { name: /^Standup/ })
		.click();
	await expect(view).toContainText('“Stadnup” looks like a duplicate of this task');
	await view.getByRole('button', { name: 'Not a duplicate' }).click();
	await expect(view.getByText('looks like a duplicate')).toHaveCount(0);
	await expect(names(page).getByLabel('Possible duplicate')).toHaveCount(0);
	expect(await page.evaluate(() => window.__fake.tasks.some((t) => t.id === 'typo'))).toBe(true);
});

test('the list is grouped by last use and can be sorted by name or time', async ({ page }) => {
	await open(page);
	const list = names(page);
	await expect(list.getByRole('heading', { name: 'This week' })).toBeVisible();
	await list.getByRole('button', { name: 'Sort: Last used' }).click();
	await expect(list.getByRole('heading', { level: 2 })).toHaveCount(0);
	const order = () =>
		list
			.getByRole('listitem')
			.evaluateAll((li) => li.map((l) => l.querySelector('.font-medium')?.textContent?.trim()));
	expect(await order()).toEqual(['Daily standup', 'Old project', 'Stadnup', 'Standup']);
	await list.getByRole('button', { name: 'Sort: Name' }).click();
	expect(await order()).toEqual(['Old project', 'Standup', 'Stadnup', 'Daily standup']);
});

test('with no task picked, an overview shows totals, duplicates and the most used', async ({
	page
}) => {
	await open(page);
	const overview = page.getByTestId('tasks-overview');
	await expect(overview).toContainText(/Task names\s*4/);
	await expect(overview).toContainText(/Used on more than one day\s*1/);
	const dups = overview.getByRole('region', { name: 'Possible duplicates' });
	await expect(dups).toContainText('Stadnup');
	await expect(
		overview.getByRole('list', { name: 'Used most often' }).getByRole('listitem').first()
	).toContainText('Standup');

	await dups.getByRole('button', { name: 'Not the same' }).click();
	await expect(dups).toHaveCount(0);

	await overview
		.getByRole('list', { name: 'Used most often' })
		.getByRole('button', { name: /^Old project/ })
		.click();
	await expect(page).toHaveURL(/task=old(\+|%20)project/);
});

test('a duplicate is merged from the overview', async ({ page }) => {
	await open(page);
	await page
		.getByRole('region', { name: 'Possible duplicates' })
		.getByRole('button', { name: 'Merge into “Standup”' })
		.click();
	await expect.poll(async () => (await fakeTask(page, 's3')).trackedSecs).toBe(50 * 60);
	await expect(page.getByRole('region', { name: 'Possible duplicates' })).toHaveCount(0);
});
