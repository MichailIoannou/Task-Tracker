import { expect, test } from '@playwright/test';
import { openApp, taskStrip } from '../helpers';
import { BREAK_TAG_ID, emptyFixture, seedFixture } from '../fake-backend';

test('Today is disabled on the current week and enabled on another', async ({ page }) => {
	await openApp(page, '/weekly');
	const todayButton = page.getByRole('button', { name: 'Today' });
	await expect(todayButton).toBeDisabled();
	await page.getByRole('button', { name: 'Previous week' }).click();
	await expect(todayButton).toBeEnabled();
	await todayButton.click();
	await expect(todayButton).toBeDisabled();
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

test('Monday to Friday always have a column; only an empty weekend folds', async ({ page }) => {
	// A Wednesday; every task of the week falls on Monday, Tuesday, Wednesday or Friday.
	const today = '2026-10-14';
	const fixture = seedFixture(today);
	const weekday = ['2026-10-12', '2026-10-13', '2026-10-16'];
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
	// The empty Thursday keeps a full column with its New Task button.
	await expect(day('Thursday', 15).getByRole('button', { name: 'New Task' })).toBeVisible();
	await expect(day('Friday', 16)).toBeVisible();
	await expect(page.getByTestId('folded-day')).toHaveCount(2);

	const monday = await day('Monday', 12).boundingBox();
	const thursday = await day('Thursday', 15).boundingBox();
	const saturday = await day('Saturday', 17).boundingBox();
	expect(monday && thursday && saturday).toBeTruthy();
	expect(thursday!.width).toBeCloseTo(monday!.width, 0);
	expect(saturday!.width).toBeLessThan(monday!.width / 3);
});

test("a folded weekend day's + opens it with the New Task box", async ({ page }) => {
	const today = '2026-10-14';
	await page.setViewportSize({ width: 1600, height: 900 });
	await openApp(page, '/weekly', { today, fixture: emptyFixture() });
	const saturday = page.getByRole('region', { name: /^Saturday/ });
	await expect(saturday).toHaveAttribute('data-testid', 'folded-day');
	await saturday.getByRole('button', { name: /^Add a task on Saturday/ }).click();

	const column = page.getByRole('region', { name: /^Saturday/ });
	await expect(column).not.toHaveAttribute('data-testid', 'folded-day');
	await expect(column.getByRole('textbox').first()).toBeFocused();
	// Cancelling folds it again.
	await page.keyboard.press('Escape');
	await expect(page.getByRole('region', { name: /^Saturday/ })).toHaveAttribute(
		'data-testid',
		'folded-day'
	);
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
