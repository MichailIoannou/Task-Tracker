import { expect, test, type Page } from '@playwright/test';
import { calls, openApp, shot } from '../helpers';

const TODAY = '2026-10-07';
const tab = (page: Page, name: string) => page.getByRole('tab', { name });

test('status tabs show one status at a time, Todo first', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	await expect(tab(page, /^Todo/)).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByRole('link', { name: 'Review pull requests' })).toBeVisible();
	await expect(
		page.getByRole('region', { name: 'Todo' }).getByRole('link', { name: 'Design notes' })
	).toHaveCount(0);

	await tab(page, /^In Progress/).click();
	await expect(
		page.getByRole('region', { name: 'In Progress' }).getByRole('link', { name: 'Design notes' })
	).toBeVisible();
	await expect(page.getByRole('link', { name: 'Review pull requests' })).toHaveCount(0);
	await shot(page, 'today-in-progress');

	// The choice is remembered while the app is open.
	await page
		.getByRole('navigation', { name: 'Main' })
		.getByRole('link', { name: 'Weekly' })
		.click();
	await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Daily' }).click();
	await expect(tab(page, /^In Progress/)).toHaveAttribute('aria-selected', 'true');
});

test('quick add in a tab creates a task with that status', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	await tab(page, /^Done/).click();
	await page.getByRole('button', { name: 'New Task' }).click();
	await page.getByRole('textbox', { name: 'Title' }).fill('Phone task');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('link', { name: 'Phone task' })).toBeVisible();
	const created = await calls(page, 'create_task');
	expect(created).toHaveLength(1);
	expect(created[0].args.task).toMatchObject({ title: 'Phone task', status: 'done', date: TODAY });
});

test('Start new task creates the task and starts its timer; pause and stop day', async ({
	page
}) => {
	await openApp(page, '/today', { today: TODAY });
	const card = page.getByRole('region', { name: 'Timer' });
	await card.getByRole('textbox', { name: 'Start new task' }).fill('Focus work');
	await page.keyboard.press('Enter');

	await expect(card.getByRole('link', { name: 'Focus work' })).toBeVisible();
	await expect(card.getByRole('button', { name: 'Pause timer' })).toBeVisible();
	await expect(card).toContainText('0:00 / 15:00');
	const log = (await calls(page)).map((c) => c.cmd);
	expect(log.indexOf('create_task')).toBeGreaterThan(-1);
	expect(log.indexOf('start_timer')).toBeGreaterThan(log.indexOf('create_task'));
	expect((await calls(page, 'create_task'))[0].args.task).toMatchObject({
		title: 'Focus work',
		status: 'in-progress',
		date: TODAY
	});
	await shot(page, 'today-timing');

	await card.getByRole('button', { name: 'Add 15 minutes' }).click();
	await expect(card).toContainText('/ 30:00');

	await card.getByRole('button', { name: 'Pause timer' }).click();
	await expect(card.getByText('Break', { exact: true })).toBeVisible();
	await expect(card.getByRole('button', { name: 'Resume timer' })).toBeVisible();
	await expect(card.getByRole('link')).toHaveCount(0);
	await shot(page, 'today-break');

	await card.getByRole('button', { name: 'Stop day' }).click();
	await expect(card.getByRole('button', { name: 'Start day' })).toBeVisible();
	await expect(card.getByRole('button', { name: /Pause|Resume/ })).toHaveCount(0);
	await expect(card).toContainText('not running');
});

test('a running day with nothing timed says so', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	await page.evaluate(() => {
		window.__fake.emit('day-changed', {
			date: '2026-10-07',
			startedAt: new Date().toISOString(),
			frozenSecs: 0,
			frozenSince: null
		});
	});
	await expect(page.getByText('nothing is being timed')).toBeVisible();
});

test('Right-click a task: context menu renames it', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	await page.getByRole('link', { name: 'Review pull requests' }).click({ button: 'right' });
	const menu = page.getByRole('dialog');
	await expect(menu.getByRole('button', { name: 'Copy title' })).toBeVisible();
	await expect(menu.getByRole('button', { name: 'Delete' })).toBeVisible();
	await menu.getByRole('button', { name: 'Rename' }).click();
	await page.getByLabel('Title').fill('Review all pull requests');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('link', { name: 'Review all pull requests' })).toBeVisible();
});

test('Move menu: change the status of a task', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	await page.getByRole('button', { name: /Move or delete “Review pull requests”/ }).click();
	await shot(page, 'move-menu');
	const sheet = page.getByRole('dialog');
	await expect(sheet.getByRole('button', { name: 'Todo' })).toHaveAttribute('aria-pressed', 'true');
	await sheet.getByRole('button', { name: 'In Progress' }).click();

	await expect(page.getByRole('link', { name: 'Review pull requests' })).toHaveCount(0);
	const updated = await calls(page, 'update_task');
	expect(updated).toHaveLength(1);
	expect(updated[0].args.task).toMatchObject({
		title: 'Review pull requests',
		status: 'in-progress'
	});
});

test('Move menu: move a task to tomorrow', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	await page.getByRole('button', { name: /Move or delete “Review pull requests”/ }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Tomorrow' }).click();

	await expect(page.getByRole('link', { name: 'Review pull requests' })).toHaveCount(0);
	const updated = await calls(page, 'update_task');
	expect(updated[0].args.task).toMatchObject({ title: 'Review pull requests', date: '2026-10-08' });
});

test('Move menu: delete asks for confirmation', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	await page.getByRole('button', { name: /Move or delete “Review pull requests”/ }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	const confirm = page.getByRole('dialog', { name: 'Delete “Review pull requests”?' });
	await expect(confirm).toBeVisible();
	await shot(page, 'delete-confirm');
	expect(await calls(page, 'delete_task')).toHaveLength(0);
	await confirm.getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('link', { name: 'Review pull requests' })).toHaveCount(0);
	expect(await calls(page, 'delete_task')).toHaveLength(1);
});

test('cards are not draggable on the phone', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	await expect(page.locator('[draggable="true"]')).toHaveCount(0);
});

test('every tappable control on Today is at least 44x44', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	const small = await page.evaluate(() => {
		const out: string[] = [];
		// Deliberate exceptions go here, by selector, with the reason.
		const allowed: string[] = [
			'ul[aria-label^="Timeline"] a' // the read-only strip's blocks: a deliberately slim 28 px strip
		];
		for (const el of document.querySelectorAll('button, a, [role=button]')) {
			if (allowed.some((s) => el.matches(s))) continue;
			const r = el.getBoundingClientRect();
			if (r.width === 0 || r.height === 0) continue;
			if (r.width < 43.5 || r.height < 43.5) {
				out.push(
					`${el.tagName} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`
				);
			}
		}
		return out;
	});
	expect(small).toEqual([]);
});

test('hold a card and drop it on a status tab moves the task; a quick tap still opens it', async ({
	page
}) => {
	await openApp(page, '/today', { today: TODAY });
	const link = page.getByRole('link', { name: 'Review pull requests' });
	const from = (await link.boundingBox())!;
	const to = (await tab(page, /^Done/).boundingBox())!;

	await page.mouse.move(from.x + 40, from.y + from.height / 2);
	await page.mouse.down();
	await page.waitForTimeout(550);
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
	await shot(page, 'hold-drag');
	await page.mouse.up();

	await expect(page.getByRole('link', { name: 'Review pull requests' })).toHaveCount(0);
	expect(page.url()).toContain('/today');
	const updated = await calls(page, 'update_task');
	expect(updated).toHaveLength(1);
	expect(updated[0].args.task).toMatchObject({ title: 'Review pull requests', status: 'done' });
	await tab(page, /^Done/).click();
	await expect(page.getByRole('link', { name: 'Review pull requests' })).toBeVisible();

	// Releasing anywhere else changes nothing.
	const box = (await page.getByRole('link', { name: 'Review pull requests' }).boundingBox())!;
	await page.mouse.move(box.x + 40, box.y + box.height / 2);
	await page.mouse.down();
	await page.waitForTimeout(550);
	await page.mouse.move(box.x + 200, box.y + box.height / 2, { steps: 4 });
	await page.mouse.up();
	expect(await calls(page, 'update_task')).toHaveLength(1);

	// A quick tap opens the task.
	await page.getByRole('link', { name: 'Review pull requests' }).click();
	await expect(page).toHaveURL(/\/task\//);
});

test('back / forward step through days; other days grey out the Start button', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	await expect(page.getByRole('button', { name: 'Start day' })).toBeVisible();
	await expect(page.getByRole('textbox', { name: 'Start new task' })).toBeVisible();
	await page.getByRole('button', { name: 'Previous day' }).click();
	// Other days are titled by their weekday (TimerCard); 2026-10-06 is a Tuesday.
	await expect(page.getByRole('heading', { name: 'Tuesday', exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Review pull requests' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Start day' })).toBeDisabled();
	await expect(page.getByRole('textbox', { name: 'Start new task' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Next day' }).click();
	await expect(page.getByRole('heading', { name: 'Daily', exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Review pull requests' })).toBeVisible();
});
