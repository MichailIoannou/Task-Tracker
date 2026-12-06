import { expect, test, type Page } from '@playwright/test';
import { calls, column, localDateKey, openApp } from '../helpers';
import { emptyFixture, type Fixture } from '../fake-backend';
import { addDays } from '../../src/lib/dates';
import type { Task } from '../../src/lib/types';

// Multi-select (the "new feature" designs): the board cards (Daily, Weekly) and the Tasks page's
// name list and days table. Every bulk action is one `apply_batch` call, so one undo step.

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const bar = (page: Page) => page.getByTestId('card-selection-bar');
/** The selectable cards' task ids, in board order. */
const boardIds = (page: Page) =>
	page
		.locator('[data-select-card]')
		.evaluateAll((els) => els.map((e) => e.getAttribute('data-select-card')!));
const card = (page: Page, title: string) =>
	page.locator('[data-select-card]').filter({ has: page.getByRole('link', { name: title }) });
const selectedCards = (page: Page) => page.locator('[data-select-card]:has([data-selected])');
const fakeIds = (page: Page) => page.evaluate(() => window.__fake.tasks.map((t) => t.id));

test.describe('Daily cards', () => {
	test('Ctrl+click toggles cards, Shift+click selects a range in board order', async ({ page }) => {
		await openApp(page, '/today');
		await card(page, 'Review pull requests').click({ modifiers: [mod] });
		await card(page, 'Design notes').click({ modifiers: [mod] });
		await expect(bar(page)).toContainText('2 selected');
		await expect(selectedCards(page)).toHaveCount(2);
		await expect(page.getByTestId('selected-check')).toHaveCount(2);
		// No task opened: the modified clicks never reached the card links.
		expect(page.url()).toMatch(/\/today$/);

		await card(page, 'Review pull requests').click({ modifiers: [mod] });
		await expect(bar(page)).toContainText('1 selected');

		// The anchor is now Review pull requests; Shift+click ranges to Buy groceries.
		const order = await boardIds(page);
		const from = order.indexOf(
			(await card(page, 'Review pull requests').getAttribute('data-select-card'))!
		);
		const to = order.indexOf((await card(page, 'Buy groceries').getAttribute('data-select-card'))!);
		await card(page, 'Buy groceries').click({ modifiers: ['Shift'] });
		await expect(bar(page)).toContainText(`${to - from + 1} selected`);
		const picked = await selectedCards(page).evaluateAll((els) =>
			els.map((e) => e.getAttribute('data-select-card'))
		);
		expect(picked).toEqual(order.slice(from, to + 1));
	});

	test('Ctrl+A selects every card, Esc clears, and typing in a field is left alone', async ({
		page
	}) => {
		await openApp(page, '/today');
		await page.locator('body').click({ position: { x: 5, y: 5 } });
		await page.keyboard.press(`${mod}+a`);
		const n = (await boardIds(page)).length;
		await expect(bar(page)).toContainText(`${n} selected`);
		await page.keyboard.press('Escape');
		await expect(bar(page)).toBeHidden();

		// In the quick-add field Ctrl+A selects its text, not the cards.
		await column(page, 'Todo').getByRole('button', { name: 'New Task' }).click();
		await page.keyboard.type('abc');
		await page.keyboard.press(`${mod}+a`);
		await expect(bar(page)).toBeHidden();
	});

	test('Status from the bar changes every selected card in one undo step', async ({ page }) => {
		await openApp(page, '/today');
		await card(page, 'Review pull requests').click({ modifiers: [mod] });
		await card(page, 'Design notes').click({ modifiers: [mod] });
		await bar(page).getByRole('button', { name: 'Status of the selected cards' }).click();
		await page.getByRole('option', { name: 'Done' }).click();
		await expect(
			column(page, 'Done').getByRole('link', { name: 'Review pull requests' })
		).toBeVisible();
		await expect(column(page, 'Done').getByRole('link', { name: 'Design notes' })).toBeVisible();
		expect(await calls(page, 'apply_batch')).toHaveLength(1);
		expect(await calls(page, 'update_task')).toHaveLength(0);

		await page.keyboard.press(`${mod}+z`);
		await expect(
			column(page, 'Todo').getByRole('link', { name: 'Review pull requests' })
		).toBeVisible();
		await expect(
			column(page, 'In Progress').getByRole('link', { name: 'Design notes' })
		).toBeVisible();
	});

	test('Delete asks with the count, deletes the selection, and Ctrl+Z brings it back', async ({
		page
	}) => {
		await openApp(page, '/today');
		const before = await fakeIds(page);
		await card(page, 'Review pull requests').click({ modifiers: [mod] });
		await card(page, 'Read a chapter').click({ modifiers: [mod] });
		await page.keyboard.press('Delete');
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('heading')).toHaveText('Delete 2 tasks?');
		await dialog.getByRole('button', { name: 'Delete' }).click();
		await expect(card(page, 'Review pull requests')).toHaveCount(0);
		await expect(card(page, 'Read a chapter')).toHaveCount(0);
		await expect(bar(page)).toBeHidden();
		expect((await fakeIds(page)).length).toBe(before.length - 2);

		await page.keyboard.press(`${mod}+z`);
		await expect(card(page, 'Review pull requests')).toHaveCount(1);
		await expect(card(page, 'Read a chapter')).toHaveCount(1);
		expect((await fakeIds(page)).sort()).toEqual([...before].sort());
	});

	test('dragging a selected card moves the whole selection', async ({ page }) => {
		await openApp(page, '/today');
		await card(page, 'Review pull requests').click({ modifiers: [mod] });
		await card(page, 'Read a chapter').click({ modifiers: [mod] });
		await card(page, 'Review pull requests').dragTo(
			column(page, 'Done').getByRole('button', { name: 'New Task' })
		);
		await expect(
			column(page, 'Done').getByRole('link', { name: 'Review pull requests' })
		).toBeVisible();
		await expect(column(page, 'Done').getByRole('link', { name: 'Read a chapter' })).toBeVisible();
		const batch = await calls(page, 'apply_batch');
		expect(batch).toHaveLength(1);
	});

	test('the selection is cleared when the day changes', async ({ page }) => {
		await openApp(page, '/today');
		await card(page, 'Review pull requests').click({ modifiers: [mod] });
		await expect(bar(page)).toBeVisible();
		await page.getByRole('button', { name: 'Previous day' }).click();
		await expect(bar(page)).toBeHidden();
	});
});

test('Weekly shares the card selection: Ctrl+A selects the week, Move to day moves them all', async ({
	page
}) => {
	await openApp(page, '/weekly');
	await page.locator('body').click({ position: { x: 5, y: 5 } });
	await card(page, 'Read a chapter').click({ modifiers: [mod] });
	await card(page, 'Buy groceries').click({ modifiers: [mod] });
	await expect(bar(page)).toContainText('2 selected');
	await bar(page).getByRole('button', { name: 'Move the selected cards to a day' }).click();
	const target = addDays(localDateKey(), 1);
	await page.locator(`[data-date-picker] [data-day="${target}"]`).click();
	await expect
		.poll(() =>
			page.evaluate(() =>
				window.__fake.tasks
					.filter((t) => ['Read a chapter', 'Buy groceries'].includes(t.title))
					.map((t) => t.date)
			)
		)
		.toEqual([target, target]);
	expect(await calls(page, 'apply_batch')).toHaveLength(1);

	await page.keyboard.press(`${mod}+a`);
	await expect(bar(page)).toContainText(`${(await boardIds(page)).length} selected`);
});

// --- the Tasks page ---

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
	const task = (id: string, title: string, date: string, mins: number, tagIds: string[] = []) =>
		({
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
		}) satisfies Task;
	f.tasks.push(
		task('s1', 'Standup', d1, 15, ['tag-work']),
		task('s2', 'Standup', d2, 10, ['tag-work']),
		task('s3', 'Standup', d3, 20, ['tag-work', 'tag-ops']),
		task('typo', 'Stadnup', d3, 30, ['tag-work']),
		task('ds', 'Daily standup', d2, 5),
		task('old', 'Old project', d1, 60)
	);
	return f;
}

const openTasks = (page: Page) => openApp(page, '/tasks', { fixture: fixture(), today });
const names = (page: Page) => page.getByRole('region', { name: 'Task names' });
const right = (page: Page) => page.getByRole('region', { name: 'Selected task' });
const nameRow = (page: Page, title: string) =>
	names(page).getByRole('button', { name: new RegExp(`^${title}( |$)`) });
const multiView = (page: Page) => page.getByTestId('multi-task-view');

test.describe('Tasks page names', () => {
	test('Ctrl+click two names shows what applies to both', async ({ page }) => {
		await openTasks(page);
		await nameRow(page, 'Standup').click();
		await nameRow(page, 'Stadnup').click({ modifiers: [mod] });
		await expect(multiView(page).getByRole('heading')).toHaveText('2 tasks selected');
		await expect(names(page)).toContainText('2 of 4 selected');
		const usage = multiView(page).getByTestId('task-usage');
		// 3 dates, one of them (d3) shared; 15 + 10 + 20 + 30 minutes.
		await expect(usage).toContainText(/Days used\s*3/);
		await expect(usage).toContainText('1 shared');
		await expect(usage).toContainText('1:15');
		// Work is on every day of both; Ops only on some.
		const tags = multiView(page).getByLabel('Tags of the selected tasks');
		await expect(tags).toContainText(/Work\s*all 2/);
		await expect(tags).toContainText(/Ops\s*1 of 2/);
		// One table of their 4 days, with whose day it is.
		await expect(
			multiView(page).getByLabel('Days of the selected tasks').locator('li')
		).toHaveCount(4);

		// Ctrl+click one away again: the other is simply the open task.
		await nameRow(page, 'Standup').click({ modifiers: [mod] });
		await expect(multiView(page)).toBeHidden();
		await expect(right(page).getByRole('textbox', { name: 'Task name' })).toHaveValue('Stadnup');
	});

	test('Shift+click selects a range in list order; Ctrl+A all visible; Esc clears', async ({
		page
	}) => {
		await openTasks(page);
		// List order: Stadnup, Standup (both last used d3), Daily standup, Old project.
		await nameRow(page, 'Stadnup').click();
		await nameRow(page, 'Old project').click({ modifiers: ['Shift'] });
		await expect(multiView(page).getByRole('heading')).toHaveText('4 tasks selected');

		await page.keyboard.press('Escape');
		await expect(multiView(page)).toBeHidden();

		// Only the names the search shows.
		await names(page).getByRole('searchbox', { name: 'Search tasks' }).fill('stand');
		await page.locator('body').click({ position: { x: 5, y: 5 } });
		await page.keyboard.press(`${mod}+a`);
		await expect(multiView(page).getByRole('heading')).toHaveText('2 tasks selected');
	});

	test('Hide all, Tag all and Merge into one are one undo step each', async ({ page }) => {
		await openTasks(page);
		await nameRow(page, 'Standup').click();
		await nameRow(page, 'Stadnup').click({ modifiers: [mod] });
		await nameRow(page, 'Daily standup').click({ modifiers: [mod] });
		await expect(multiView(page).getByRole('heading')).toHaveText('3 tasks selected');

		await multiView(page).getByRole('button', { name: 'Add Ops to all' }).click();
		await expect
			.poll(() =>
				page.evaluate(() =>
					window.__fake.tasks.filter((t) => t.tagIds.includes('tag-ops')).map((t) => t.id)
				)
			)
			.toHaveLength(5);

		await multiView(page).getByRole('button', { name: 'Hide all 3' }).click();
		await expect
			.poll(() => page.evaluate(() => [...window.__fake.hiddenTitles].sort()))
			.toEqual(['daily standup', 'stadnup', 'standup']);
		expect(await calls(page, 'apply_batch')).toHaveLength(2);

		await multiView(page).getByRole('button', { name: 'Merge into one…' }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('heading')).toHaveText('Merge 3 tasks into one');
		// The name used on the most days is kept unless another is picked.
		await expect(dialog.getByRole('radio', { name: /Standup/ }).first()).toHaveAttribute(
			'aria-checked',
			'true'
		);
		await dialog.getByRole('button', { name: 'Merge into “Standup”' }).click();
		await expect
			.poll(() => page.evaluate(() => [...new Set(window.__fake.tasks.map((t) => t.title))]))
			.toEqual(['Standup', 'Old project']);
		await expect(right(page).getByRole('textbox', { name: 'Task name' })).toHaveValue('Standup');

		await page.keyboard.press(`${mod}+z`);
		await expect
			.poll(() => page.evaluate(() => window.__fake.tasks.map((t) => t.title).sort()))
			.toEqual(['Daily standup', 'Old project', 'Stadnup', 'Standup', 'Standup', 'Standup']);
	});
});

test('the days table: Shift+click range, Ctrl+A when focused, Delete with a confirm, Esc clears', async ({
	page
}) => {
	await openTasks(page);
	await nameRow(page, 'Standup').click();
	const table = right(page).getByRole('group', { name: 'Days' });
	const boxes = table.getByRole('checkbox');
	await expect(boxes).toHaveCount(3);

	await boxes.nth(0).click();
	await boxes.nth(2).click({ modifiers: ['Shift'] });
	await expect(right(page)).toContainText('3 days chosen');

	await page.keyboard.press('Escape');
	await expect(right(page)).not.toContainText('days chosen');

	await boxes.nth(1).click();
	await page.keyboard.press(`${mod}+a`);
	await expect(right(page)).toContainText('3 days chosen');
	// Ctrl+A in the table chose days, not names.
	await expect(multiView(page)).toBeHidden();

	await boxes.nth(0).click();
	await page.keyboard.press('Delete');
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByRole('heading')).toHaveText('Delete 2 days of “Standup”?');
	await dialog.getByRole('button', { name: 'Delete' }).click();
	await expect(boxes).toHaveCount(1);
	expect(await calls(page, 'apply_batch')).toHaveLength(1);
});
