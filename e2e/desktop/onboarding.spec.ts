import { expect, test, type Page } from '@playwright/test';
import { calls, emitTick, localDateKey, openApp, taskCard } from '../helpers';
import { emptyFixture, seedFixture } from '../fake-backend';
import { addDays } from '../../src/lib/dates';

// The onboarding hints (src/lib/hints): the first-run welcome and its three hints, the hints the views add the
// first time they are met, Skip with Undo, Esc, and Settings → Hints. Other specs start with every hint seen.

const today = localDateKey();
const overlay = (page: Page) => page.getByTestId('hint-overlay');
const hint = (page: Page) => page.getByRole('dialog', { name: 'Hint' });
const welcome = (page: Page) => page.getByRole('dialog', { name: 'Welcome to Task Tracker' });

/** The hints state as last saved through `update_settings`. */
async function savedHints(page: Page) {
	const updates = (await calls(page, 'update_settings')).filter(
		(c) => 'hints' in (c.args.patch as object)
	);
	return (updates.at(-1)?.args.patch as { hints?: unknown })?.hints;
}

/** A fresh install: no tasks and no saved hints state. */
const openFresh = (page: Page) =>
	openApp(page, '/today', { fixture: emptyFixture(), today, hints: null });

test('a fresh install opens with the welcome, then three hints; Got it marks the first run seen', async ({
	page
}) => {
	await openFresh(page);
	await expect(welcome(page)).toBeVisible();
	await expect(welcome(page)).toContainText('Three quick hints show the basics.');
	await expect(welcome(page)).toContainText('You can replay them in Settings.');
	// Enter = Show me: the main button has the focus.
	await expect(page.getByRole('button', { name: 'Show me' })).toBeFocused();
	await page.keyboard.press('Enter');

	await expect(hint(page)).toContainText('Click to start tracking your day. Click again to stop.');
	await expect(hint(page)).toContainText('1 of 3');
	// A click anywhere goes on, and the highlighted control does not react.
	const startDay = (await page.getByRole('button', { name: 'Start day' }).boundingBox())!;
	await page.mouse.click(startDay.x + startDay.width / 2, startDay.y + startDay.height / 2);
	expect(await calls(page, 'start_day')).toHaveLength(0);

	await expect(hint(page)).toContainText('Add a task here.');
	await expect(hint(page)).toContainText('2 of 3');
	await hint(page).getByRole('button', { name: 'Next', exact: true }).click();

	await expect(hint(page)).toContainText('Switch views here: your week, month and stats.');
	await expect(hint(page)).toContainText('3 of 3');
	await hint(page).getByRole('button', { name: 'Got it' }).click();

	await expect(overlay(page)).toHaveCount(0);
	expect(await savedHints(page)).toEqual({ on: true, seen: ['firstRun'] });
});

test('the hint points at its target: below the New Task button, with the ring around it', async ({
	page
}) => {
	await openFresh(page);
	await page.getByRole('button', { name: 'Show me' }).click();
	await page.keyboard.press('Enter');
	await expect(hint(page)).toContainText('Add a task here.');

	const target = (await page.locator('[data-hint="new-task"]').first().boundingBox())!;
	const callout = (await hint(page).boundingBox())!;
	expect(callout.y).toBeGreaterThan(target.y + target.height);
	expect(Math.abs(callout.x + callout.width / 2 - (target.x + target.width / 2))).toBeLessThan(
		target.width / 2 + callout.width / 2
	);

	// It follows its target through a window resize.
	await page.setViewportSize({ width: 900, height: 700 });
	await expect
		.poll(async () => {
			const t = (await page.locator('[data-hint="new-task"]').first().boundingBox())!;
			const c = (await hint(page).boundingBox())!;
			return c.y > t.y + t.height && c.y - (t.y + t.height) < 40;
		})
		.toBe(true);
});

test('Esc closes the sequence and counts it as seen', async ({ page }) => {
	await openFresh(page);
	await page.getByRole('button', { name: 'Show me' }).click();
	await expect(hint(page)).toContainText('1 of 3');
	await page.keyboard.press('Escape');
	await expect(overlay(page)).toHaveCount(0);
	expect(await savedHints(page)).toEqual({ on: true, seen: ['firstRun'] });
});

test('Skip turns hints off with a toast; Undo turns them back on and picks up where it was', async ({
	page
}) => {
	await openFresh(page);
	await page.getByRole('button', { name: 'Show me' }).click();
	await hint(page).getByRole('button', { name: 'Next', exact: true }).click();
	await expect(hint(page)).toContainText('2 of 3');
	await hint(page).getByRole('button', { name: 'Skip' }).click();

	await expect(overlay(page)).toHaveCount(0);
	await expect(page.getByText('Hints turned off')).toBeVisible();
	await expect(page.getByText('Replay them in Settings.')).toBeVisible();
	expect(await savedHints(page)).toEqual({ on: false, seen: [] });

	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(hint(page)).toContainText('Add a task here.');
	await expect(hint(page)).toContainText('2 of 3');
	expect(await savedHints(page)).toEqual({ on: true, seen: [] });
});

test('Esc on the welcome is Skip: hints off', async ({ page }) => {
	await openFresh(page);
	await expect(welcome(page)).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(overlay(page)).toHaveCount(0);
	await expect(page.getByText('Hints turned off')).toBeVisible();
	expect(await savedHints(page)).toEqual({ on: false, seen: [] });
});

test('an existing user (tasks, no saved hints) gets no welcome and is marked as having seen them all', async ({
	page
}) => {
	await openApp(page, '/today', { today, hints: null });
	await expect
		.poll(() => savedHints(page))
		.toEqual({ on: true, seen: ['firstRun', 'daily', 'taskPopup', 'timerPopup'] });
	await expect(overlay(page)).toHaveCount(0);
	await expect(welcome(page)).toHaveCount(0);
});

test('Settings → Hints: Replay hints shows the welcome again on the Daily page', async ({
	page
}) => {
	await openApp(page, '/settings', { today });
	const card = page.getByTestId('hints-card');
	await expect(card.getByRole('switch', { name: 'Show hints' })).toHaveAttribute(
		'aria-checked',
		'true'
	);
	await card.getByRole('button', { name: 'Replay hints' }).click();
	await expect(page).toHaveURL(/\/today$/);
	await expect(welcome(page)).toBeVisible();
	expect(await savedHints(page)).toEqual({ on: true, seen: [] });
});

test('Settings → Hints: the switch turns hints off and on', async ({ page }) => {
	await openApp(page, '/settings', { today });
	const sw = page.getByTestId('hints-card').getByRole('switch', { name: 'Show hints' });
	await sw.click();
	await expect(sw).toHaveAttribute('aria-checked', 'false');
	expect(await savedHints(page)).toMatchObject({ on: false });
	await sw.click();
	await expect(sw).toHaveAttribute('aria-checked', 'true');
	expect(await savedHints(page)).toMatchObject({ on: true });
});

test('Daily: the first time the board has a task card, its dot and the timeline get a hint each', async ({
	page
}) => {
	await openApp(page, '/today', { today, hints: { on: true, seen: ['firstRun'] } });
	await expect(hint(page)).toContainText('Click a task’s dot to time it. Click it again to pause.');
	await expect(hint(page)).toContainText('1 of 2');
	await page.keyboard.press('Enter');
	await expect(hint(page)).toContainText('Drag a block or its edges to fix the times.');
	// The timeline is at the bottom: the callout goes above it.
	const strip = (await page.locator('[data-hint="timeline"]').boundingBox())!;
	expect((await hint(page).boundingBox())!.y).toBeLessThan(strip.y);
	await hint(page).getByRole('button', { name: 'Got it' }).click();
	await expect(overlay(page)).toHaveCount(0);
	expect(await savedHints(page)).toEqual({ on: true, seen: ['firstRun', 'daily'] });
});

test('Daily hints wait for the first run, and stay away with hints off', async ({ page }) => {
	await openApp(page, '/today', { today, hints: { on: false, seen: ['firstRun'] } });
	await expect(page.locator('[data-hint="task-dot"]').first()).toBeVisible();
	await page.waitForTimeout(300);
	await expect(overlay(page)).toHaveCount(0);
});

test('Task popup: the first task used on several days gets one hint, with no counter', async ({
	page
}) => {
	const fixture = seedFixture(today);
	const notes = fixture.tasks.find((t) => t.title === 'Design notes')!;
	fixture.tasks.push({ ...notes, id: 'notes-earlier', date: addDays(today, -2) });
	await openApp(page, '/today', {
		fixture,
		today,
		hints: { on: true, seen: ['firstRun', 'daily'] }
	});
	await expect(overlay(page)).toHaveCount(0);
	await taskCard(page, 'Design notes').getByRole('link', { name: 'Design notes' }).click();

	await expect(hint(page)).toContainText(
		'A task used on several days is one task. Click a day to show it.'
	);
	await expect(hint(page)).not.toContainText('of 1');
	await hint(page).getByRole('button', { name: 'Got it' }).click();
	await expect(overlay(page)).toHaveCount(0);
	expect(await savedHints(page)).toEqual({ on: true, seen: ['firstRun', 'daily', 'taskPopup'] });
});

test('Timer popup: the first time it shows, the dot and the hiding get a hint; the window grows meanwhile', async ({
	page
}) => {
	await page.setViewportSize({ width: 380, height: 240 });
	await openApp(page, '/popup', {
		today,
		hints: { on: true, seen: ['firstRun', 'daily', 'taskPopup'] }
	});
	await emitTick(page, { taskId: 'task-1', plannedSecs: 3600, elapsedSecs: 600 });

	await expect(hint(page)).toContainText('Click the dot to pause or resume.');
	await expect(hint(page)).toContainText('1 of 2');
	await expect.poll(() => page.evaluate(() => window.__fake.popupExpanded)).toBe(true);
	await page.keyboard.press('Enter');
	// The fake backend is Linux-like (no built-in key), so the hint points to Settings.
	await expect(hint(page)).toContainText(
		'The popup hides itself while you work. Settings → Shortcuts shows how to bring it back.'
	);
	await hint(page).getByRole('button', { name: 'Got it' }).click();
	await expect(overlay(page)).toHaveCount(0);
	await expect.poll(() => page.evaluate(() => window.__fake.popupExpanded)).toBe(false);
	expect(await savedHints(page)).toEqual({
		on: true,
		seen: ['firstRun', 'daily', 'taskPopup', 'timerPopup']
	});
});
