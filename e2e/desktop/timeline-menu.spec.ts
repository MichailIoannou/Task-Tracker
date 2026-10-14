import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { seedFixture } from '../fake-backend';
import {
	clockOf,
	localDateKey,
	addStretch,
	openApp,
	pxPerMin,
	shot,
	timelineStrip
} from '../helpers';

test.use({ viewport: { width: 1280, height: 800 } });

test('right-clicking a block opens a menu with Open, Rename and Delete', async ({ page }) => {
	await openApp(page, '/today');
	const block = timelineStrip(page).getByRole('link', { name: /^Buy groceries · / });
	await block.click({ button: 'right' });
	const menu = page.getByRole('menu');
	await expect(menu.getByRole('menuitem')).toHaveText(['Open', 'Rename', 'Delete']);
	// A right press starts no drag.
	await expect(page.getByTestId('timeline-drag-label')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(menu).toHaveCount(0);
	await expect(block).toBeFocused();
	await expect(page).toHaveURL(/\/today/);
});

test('Open goes to the task page', async ({ page }) => {
	await openApp(page, '/today');
	await timelineStrip(page)
		.getByRole('link', { name: /^Buy groceries · / })
		.click({ button: 'right' });
	await page.getByRole('menuitem', { name: 'Open' }).click();
	await expect(page.getByLabel('Task', { exact: true })).toBeVisible();
});

test('Rename changes the title, Escape cancels and an empty title is refused', async ({ page }) => {
	await openApp(page, '/today');
	const block = () => timelineStrip(page).getByRole('link', { name: /^Buy groceries · / });
	await block().click({ button: 'right' });
	await page.getByRole('menuitem', { name: 'Rename' }).click();
	const input = page.getByRole('textbox', { name: 'Title' });
	await expect(input).toHaveValue('Buy groceries');
	await expect(input).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(input).toHaveCount(0);

	await block().click({ button: 'right' });
	await page.getByRole('menuitem', { name: 'Rename' }).click();
	await input.fill('   ');
	await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
	await input.press('Enter');
	await expect(input).toBeVisible();
	await input.fill('Buy bread');
	await input.press('Enter');
	await expect(timelineStrip(page).getByRole('link', { name: /^Buy bread · / })).toBeVisible();
	await expect(timelineStrip(page).getByRole('link', { name: /^Buy groceries · / })).toHaveCount(0);
});

test('Delete on a block removes only that block', async ({ page }) => {
	await openApp(page, '/today');
	const block = timelineStrip(page).getByRole('link', { name: /^Buy groceries · / });
	await block.click({ button: 'right' });
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await expect(block).toHaveCount(0);
});

test('a task of a status column has the menu too; Delete asks first and removes the task', async ({
	page
}) => {
	await openApp(page, '/today');
	const item = page.getByRole('listitem').filter({ hasText: 'Buy groceries' }).first();
	await item.click({ button: 'right' });
	await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText([
		'Open',
		'Rename',
		'Delete'
	]);
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await expect(page.getByRole('dialog')).toContainText('Delete “Buy groceries”?');
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('listitem').filter({ hasText: 'Buy groceries' })).toHaveCount(0);
});

/**
 * Right-clicks the strip's empty space at `minutes` after 10:30, where "Buy groceries" (10:30-11:00)
 * starts (the clock stands at 11:30, so 11:00-11:30 is free), taking the scale from that block.
 */
async function rightClickAt(page: Page, minutes: number) {
	const list = timelineStrip(page);
	const groceries = list.getByRole('link', { name: /^Buy groceries · / });
	const box = (await groceries.boundingBox())!;
	const ppm = await pxPerMin(groceries, 30);
	const listBox = (await list.boundingBox())!;
	const x = box.x + minutes * ppm;
	const y = listBox.y + 4;
	// The point must be the list itself: no block, handle or planned part under it.
	expect(await list.evaluate((el, p) => document.elementFromPoint(p.x, p.y) === el, { x, y })).toBe(
		true
	);
	await page.mouse.click(x, y, { button: 'right' });
}

const breaks = (page: Page) =>
	page.evaluate(() =>
		window.__fake.tasks
			.filter((t) => t.title === 'Break')
			.map((t) => ({ trackedSecs: t.trackedSecs, stretches: t.stretches, status: t.status }))
	);

test('a right-click on empty strip space offers Add task and Add break, a block still has its own menu', async ({
	page
}) => {
	await openApp(page, '/today');
	await rightClickAt(page, 40);
	await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Add task', 'Add break']);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('menu')).toHaveCount(0);
	await timelineStrip(page)
		.getByRole('link', { name: /^Buy groceries · / })
		.click({ button: 'right' });
	await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText([
		'Open',
		'Rename',
		'Delete'
	]);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('menu')).toHaveCount(0);
});

test('Add break adds a quarter-hour Break where it was clicked', async ({ page }) => {
	await openApp(page, '/today');
	const before = (await breaks(page)).length;
	await rightClickAt(page, 40); // about 11:10
	await page.getByRole('menuitem', { name: 'Add break' }).click();
	await expect(page.getByRole('menu')).toHaveCount(0);
	await expect.poll(async () => (await breaks(page)).length).toBe(before + 1);
	const added = (await breaks(page)).find((b) => clockOf(b.stretches[0].start) >= '11:00')!;
	expect(added.status).toBe('done');
	const [stretch] = added.stretches;
	const start = Date.parse(stretch.start);
	expect(Date.parse(stretch.end) - start).toBe(15 * 60_000);
	// About 11:10 (the click is read to the whole minute from a pixel).
	expect(clockOf(stretch.start) >= '11:08' && clockOf(stretch.start) <= '11:12').toBe(true);
	await expect(
		timelineStrip(page).getByRole('link', {
			name: new RegExp(`^Break · ${clockOf(stretch.start)}–`)
		})
	).toBeVisible();
});

test('Add break is cut short by the next block and by now', async ({ page }) => {
	await openApp(page, '/today');
	// By now: 11:20 + 15 minutes would pass the clock (11:30).
	await rightClickAt(page, 50);
	await page.getByRole('menuitem', { name: 'Add break' }).click();
	await expect.poll(async () => (await breaks(page)).some((b) => b.trackedSecs < 900)).toBe(true);
	const byNow = (await breaks(page)).find((b) => b.trackedSecs < 900)!;
	expect(clockOf(byNow.stretches[0].end)).toBe('11:30');

	// By the next block: remove "Fix the flaky sync" (09:45-10:30), then click about 10:20, 10 minutes
	// before "Buy groceries".
	await timelineStrip(page)
		.getByRole('link', { name: /^Fix the flaky sync · / })
		.click({ button: 'right' });
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await expect(
		timelineStrip(page).getByRole('link', { name: /^Fix the flaky sync · / })
	).toHaveCount(0);
	await rightClickAt(page, -10);
	await page.getByRole('menuitem', { name: 'Add break' }).click();
	await expect
		.poll(async () => (await breaks(page)).some((b) => clockOf(b.stretches[0].end) === '10:30'))
		.toBe(true);
	const cut = (await breaks(page)).find((b) => clockOf(b.stretches[0].end) === '10:30')!;
	expect(cut.trackedSecs).toBeLessThan(900);
	expect(cut.trackedSecs).toBeGreaterThanOrEqual(9 * 60);
});

test('Add task opens the add-task box at the click; Enter adds the task on the timeline there', async ({
	page
}) => {
	await openApp(page, '/today');
	await rightClickAt(page, 40);
	await page.getByRole('menuitem', { name: 'Add task' }).click();
	const panel = page.getByTestId('timeline-add-task');
	const title = panel.getByRole('textbox', { name: 'Title' });
	await expect(title).toBeVisible();
	await expect(title).toBeFocused();
	// The task list's box: name, date, duration and tags.
	await expect(panel.getByPlaceholder('Search...')).toBeVisible();
	await title.fill('Write the notes');
	await title.press('Enter');
	const block = timelineStrip(page).getByRole('link', { name: /^Write the notes · 11:/ });
	await expect(block).toBeVisible();
	await expect(panel).toHaveCount(0);
	const task = await page.evaluate(() =>
		window.__fake.tasks.find((t) => t.title === 'Write the notes')!
	);
	expect(task.stretches).toHaveLength(1);
	expect(
		clockOf(task.stretches[0].start) >= '11:08' && clockOf(task.stretches[0].start) <= '11:12'
	).toBe(true);
});

test('Escape in the Add task box adds nothing', async ({ page }) => {
	await openApp(page, '/today');
	const count = await page.evaluate(() => window.__fake.tasks.length);
	await rightClickAt(page, 40);
	await page.getByRole('menuitem', { name: 'Add task' }).click();
	const title = page.getByTestId('timeline-add-task').getByRole('textbox', { name: 'Title' });
	await title.fill('Never added');
	await title.press('Escape');
	await expect(page.getByTestId('timeline-add-task')).toHaveCount(0);
	expect(await page.evaluate(() => window.__fake.tasks.length)).toBe(count);
	await expect(timelineStrip(page).getByRole('link', { name: /^Never added · / })).toHaveCount(0);
});

const fakeTaskNamed = (page: Page, title: string) =>
	page.evaluate((title) => window.__fake.tasks.find((t) => t.title === title)!, title);

test('after Escape, a right-click on the same spot opens the box again, focused', async ({
	page
}) => {
	await openApp(page, '/today');
	const panel = page.getByTestId('timeline-add-task');
	const title = panel.getByRole('textbox', { name: 'Title' });
	await rightClickAt(page, 40);
	await page.getByRole('menuitem', { name: 'Add task' }).click();
	await expect(title).toBeFocused();
	await title.press('Escape');
	await expect(panel).toHaveCount(0);
	await rightClickAt(page, 40);
	await page.getByRole('menuitem', { name: 'Add task' }).click();
	await expect(title).toBeVisible();
	await expect(title).toBeFocused();
	await shot(page, 'timeline-add-task-panel');
});

test('a second Add task while the first box is open still places the first task at its spot', async ({
	page
}) => {
	await openApp(page, '/today');
	const panel = page.getByTestId('timeline-add-task');
	const title = panel.getByRole('textbox', { name: 'Title' });
	await rightClickAt(page, 40); // about 11:10
	await page.getByRole('menuitem', { name: 'Add task' }).click();
	await title.fill('First one');
	// The right-click outside saves the first box.
	// About 11:27: free even after the first task's quarter hour (11:10-11:25).
	await rightClickAt(page, 57);
	await page.getByRole('menuitem', { name: 'Add task' }).click();
	await expect(title).toBeFocused();
	await expect(timelineStrip(page).getByRole('link', { name: /^First one · 11:/ })).toBeVisible();
	const first = await fakeTaskNamed(page, 'First one');
	const start = clockOf(first.stretches[0].start);
	expect(start >= '11:08' && start <= '11:12').toBe(true);
	// The second panel is still open.
	await expect(title).toBeVisible();
	await title.fill('Second one');
	await title.press('Enter');
	await expect(timelineStrip(page).getByRole('link', { name: /^Second one · 11:/ })).toBeVisible();
	const second = await fakeTaskNamed(page, 'Second one');
	expect(clockOf(second.stretches[0].start) >= '11:25').toBe(true);
});

test('Add task in the past makes an In Progress task, in the future a To Do one with a planned block', async ({
	page
}) => {
	// The strip reaches 14:00 because Design notes has a planned segment 13:00-14:00 after now (11:30).
	const today = localDateKey();
	const fixture = seedFixture(today);
	addStretch(fixture, today, 'task-notes', '13:00', '13:00', '14:00');
	await openApp(page, '/today', { fixture });
	const title = page.getByTestId('timeline-add-task').getByRole('textbox', { name: 'Title' });
	await rightClickAt(page, 40); // about 11:10
	await page.getByRole('menuitem', { name: 'Add task' }).click();
	await title.fill('Past task');
	await title.press('Enter');
	await expect(timelineStrip(page).getByRole('link', { name: /^Past task · / })).toBeVisible();
	const past = await fakeTaskNamed(page, 'Past task');
	expect(past.status).toBe('in-progress');
	expect(past.stretches[0].start).not.toBe(past.stretches[0].end);

	await rightClickAt(page, 90); // about 12:00
	await page.getByRole('menuitem', { name: 'Add task' }).click();
	await title.fill('Future task');
	await title.press('Enter');
	await expect
		.poll(async () => (await fakeTaskNamed(page, 'Future task'))?.stretches.length)
		.toBe(1);
	const future = await fakeTaskNamed(page, 'Future task');
	expect(future.status).toBe('todo');
	const [s] = future.stretches;
	expect(s.start).toBe(s.end);
	expect(s.planEnd).toBeTruthy();
});

test('Renaming onto another task of the day asks to merge: No keeps both, Yes merges', async ({
	page
}) => {
	await openApp(page, '/today');
	const rename = async () => {
		await timelineStrip(page)
			.getByRole('link', { name: /^Buy groceries · / })
			.first()
			.click({ button: 'right' });
		await page.getByRole('menuitem', { name: 'Rename' }).click();
		const input = page.getByRole('textbox', { name: 'Title' });
		await input.fill('morning email TRIAGE');
		await input.press('Enter');
	};
	await rename();
	await expect(page.getByRole('dialog', { name: /Merge with/ })).toBeVisible();
	await page.getByRole('button', { name: 'No', exact: true }).click();
	await expect(
		timelineStrip(page)
			.getByRole('link', { name: /^Buy groceries · / })
			.first()
	).toBeVisible();

	await rename();
	await page.getByRole('button', { name: 'Yes, merge' }).click();
	await expect(timelineStrip(page).getByRole('link', { name: /^Buy groceries · / })).toHaveCount(0);
	await expect(
		timelineStrip(page)
			.getByRole('link', { name: /^morning email TRIAGE · / })
			.first()
	).toBeVisible();
});
