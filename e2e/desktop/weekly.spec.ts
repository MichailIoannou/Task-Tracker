import { expect, test } from '@playwright/test';
import { openApp, taskStrip } from '../helpers';
import { BREAK_TAG_ID, seedFixture } from '../fake-backend';

test('Go To Current is disabled on the current week and enabled on another', async ({ page }) => {
	await openApp(page, '/weekly');
	const goCurrent = page.getByRole('button', { name: 'Go To Current' });
	await expect(goCurrent).toBeDisabled();
	await page.getByRole('button', { name: 'Previous week' }).click();
	await expect(goCurrent).toBeEnabled();
	await goCurrent.click();
	await expect(goCurrent).toBeDisabled();
});

for (const { route, down, back: backName } of [
	{ route: '/weekly', down: 'Show Statistics', back: 'Show days' },
	{ route: '/calendar', down: 'Show Statistics', back: 'Show calendar' }
]) {
	test(`${route}: the back button shows on the second page and returns to the first`, async ({
		page
	}) => {
		await openApp(page, route);
		const back = page.getByRole('button', { name: backName });
		await expect(back).toHaveCount(0);
		await page.getByRole('button', { name: down }).click();
		await expect(back).toBeVisible();
		await back.click();
		await expect(back).toHaveCount(0);
	});
}

test('days with no tasks are hidden and the rest share the width', async ({ page }) => {
	// A Wednesday; every task of the week falls Monday to Friday.
	const today = '2026-10-14';
	const fixture = seedFixture(today);
	const weekday = ['2026-10-12', '2026-10-13', '2026-10-15', '2026-10-16'];
	let i = 0;
	for (const t of fixture.tasks) {
		if (t.date && t.date !== today) t.date = weekday[i++ % weekday.length];
	}
	await page.setViewportSize({ width: 1600, height: 900 });
	await openApp(page, '/weekly', { fixture, today });

	// Long dates in either day/month order, depending on the machine's locale.
	const day = (weekdayName: string, n: number) =>
		page.getByRole('region', {
			name: new RegExp(`^${weekdayName}.*(October ${n}|${n} October)`)
		});
	await expect(day('Friday', 16)).toBeVisible();
	await expect(day('Wednesday', 14)).toBeVisible();
	await expect(day('Saturday', 17)).toHaveCount(0);
	await expect(day('Sunday', 18)).toHaveCount(0);

	const column = await day('Monday', 12).boundingBox();
	const grid = await day('Monday', 12).locator('..').boundingBox();
	expect(column && grid).toBeTruthy();
	// Five columns, so each is well over a seventh of the board.
	expect(column!.width).toBeGreaterThan(grid!.width / 6);
});

test("a past day's breaks are one card, and its view lists every break taken that day", async ({
	page
}) => {
	// A Wednesday, so the Tuesday before is a past day of the same week.
	const today = '2026-10-14';
	const past = '2026-10-13';
	const fixture = seedFixture(today);
	const brk = (
		id: string,
		secs: number,
		stretches: { start: string; end: string; planEnd?: string }[]
	) => ({
		...fixture.tasks[0],
		id,
		title: 'Break',
		date: past,
		status: 'done' as const,
		tagIds: [BREAK_TAG_ID],
		tracked: true,
		trackedSecs: secs,
		stretches
	});
	const at = (hm: string) => `${past}T${hm}:00`;
	fixture.tasks.push(
		brk('b1', 600, [{ start: at('10:00'), end: at('10:10') }]),
		brk('b2', 300, [{ start: at('14:00'), end: at('14:05') }]),
		// Never taken: only planned, 0 minutes tracked.
		brk('b3', 0, [{ start: at('16:00'), end: at('16:00'), planEnd: at('16:15') }]),
		{ ...brk('b4', 0, []), date: today }
	);
	await openApp(page, '/weekly', { fixture, today });

	const tuesday = page.getByRole('region', { name: /^Tuesday/ });
	await expect(tuesday.getByRole('link', { name: 'Break', exact: true })).toHaveCount(0);
	const card = tuesday.getByTestId('day-breaks');
	await expect(card).toHaveCount(1);
	await expect(card).toContainText('0:15 · 2');
	// Today's breaks stay their own cards, but one with no time is not shown.
	const wednesday = page.getByRole('region', { name: /^Wednesday/ });
	await expect(wednesday.getByTestId('day-breaks')).toHaveCount(0);
	await expect(wednesday.getByRole('link', { name: 'Break', exact: true })).toHaveCount(1);

	await card.getByRole('link', { name: 'Breaks' }).click();
	const panel = page.getByLabel('Task', { exact: true });
	await expect(taskStrip(panel)).toBeVisible();
	const rows = panel.getByRole('region', { name: 'Tracked' }).getByRole('listitem');
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(0)).toContainText('(0:10)');
});
