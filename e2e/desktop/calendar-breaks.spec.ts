import { expect, test } from '@playwright/test';
import { openApp } from '../helpers';
import { BREAK_TAG_ID, seedFixture } from '../fake-backend';

test("the Calendar's day shows its breaks as one card, a break with no time left out", async ({
	page
}) => {
	const today = '2026-10-14';
	const fixture = seedFixture(today);
	const at = (hm: string) => `${today}T${hm}:00`;
	const brk = (id: string, secs: number, start: string, end: string) => ({
		...fixture.tasks[0],
		id,
		title: 'Break',
		date: today,
		status: 'done' as const,
		tagIds: [BREAK_TAG_ID],
		tracked: secs > 0,
		trackedSecs: secs,
		stretches: [{ start: at(start), end: at(end) }]
	});
	fixture.tasks.push(
		brk('b1', 600, '10:00', '10:10'),
		brk('b2', 300, '14:00', '14:05'),
		brk('b3', 0, '16:00', '16:00')
	);
	// The seed has a 15-minute break of its own that day: three breaks with time in all.
	await openApp(page, '/calendar', { fixture, today });

	const done = page.getByRole('region', { name: 'Done' });
	await expect(done.getByRole('link', { name: 'Break', exact: true })).toHaveCount(0);
	const card = page.getByTestId('day-breaks');
	await expect(card).toHaveCount(1);
	await expect(done.getByTestId('day-breaks')).toContainText('0:30 · 3');
	await card.getByRole('link', { name: 'Breaks' }).click();
	await expect(page.getByLabel('Task', { exact: true })).toBeVisible();
});
