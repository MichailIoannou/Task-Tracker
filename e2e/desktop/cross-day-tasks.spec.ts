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
	await expect(list.getByRole('button')).toHaveCount(4);
	await list.getByRole('button', { name: /^Standup/ }).click();
	await expect(page).toHaveURL(/task=standup/);
	await expect(selected(page).getByTestId('task-usage')).toContainText('Used on 3 days');
	await expect(selected(page).getByTestId('task-usage')).toContainText('0:45 tracked');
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
	await expect(dialog).toContainText('1 day has both');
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
	await selected(page).getByRole('switch', { name: 'Hide from suggestions' }).click();
	await expect.poll(() => page.evaluate(() => window.__fake.hiddenTitles)).toEqual(['old project']);
	await expect(names(page).getByRole('button', { name: /^Old project/ })).toHaveCount(0);
	await names(page).getByRole('switch', { name: 'Show hidden' }).click();
	await expect(names(page).getByRole('button', { name: /^Old project/ })).toContainText('hidden');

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
	await view.getByRole('button', { name: 'Split off 1 day…' }).click();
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
	await expect(selected(page).getByTestId('task-usage')).toContainText('Used on 3 days');
});
