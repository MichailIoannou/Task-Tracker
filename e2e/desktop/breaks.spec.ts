import { expect, test } from '@playwright/test';
import {
	trackedTask,
	calls,
	clockOf,
	column,
	dragBy,
	fakeTask,
	fakeTimer,
	localDateKey,
	openApp,
	shot,
	taskCard,
	timelineStrip
} from '../helpers';
import { BREAK_TAG_ID, seedFixture } from '../fake-backend';

test('breaks are not listed in the task columns', async ({ page }) => {
	await openApp(page, '/today');
	await expect(column(page, 'Done').getByRole('link', { name: 'Break', exact: true })).toHaveCount(
		0
	);
});

test('the break box shows the total and number of breaks', async ({ page }) => {
	await openApp(page, '/today');
	// Seeded: one 15 minute break.
	await expect(page.getByTestId('break-total')).toHaveText('0:15');
	await expect(page.getByTestId('break-count')).toHaveText('1 break');
});

test('Start break pauses the timed task into a break', async ({ page }) => {
	await openApp(page, '/today');
	await taskCard(page, 'Review pull requests').getByRole('button', { name: 'Start timer' }).click();
	await page.getByRole('button', { name: 'Start break' }).click();
	await expect.poll(async () => (await calls(page, 'pause_timer')).length).toBe(1);
	expect((await fakeTimer(page))?.isBreak).toBe(true);
	await expect(
		column(page, 'In Progress').getByRole('link', { name: 'Break', exact: true })
	).toHaveCount(0);
	// Pressing the box during that break resumes the task.
	await page.getByRole('button', { name: 'Resume task' }).click();
	await expect.poll(async () => (await calls(page, 'resume_timer')).length).toBe(1);
	expect((await fakeTimer(page))?.isBreak).toBe(false);
});

test('starting a task right after a short break removes the break task', async ({ page }) => {
	await openApp(page, '/today');
	await taskCard(page, 'Review pull requests').getByRole('button', { name: 'Start timer' }).click();
	await page.getByRole('button', { name: 'Start break' }).click();
	await expect.poll(async () => (await fakeTimer(page))?.isBreak).toBe(true);
	await taskCard(page, 'Write the weekly report')
		.getByRole('button', { name: 'Start timer' })
		.click();
	expect(
		await page.evaluate(
			(breakTagId) =>
				window.__fake.tasks.some(
					(t) =>
						t.tagIds.includes(breakTagId) &&
						t.status !== 'done' &&
						t.date !== null &&
						t.stretches.length === 0
				),
			BREAK_TAG_ID
		)
	).toBe(false);
	expect((await calls(page, 'start_timer')).at(-1)!.args).toMatchObject({ taskId: 'task-1' });
});

test('with the day not started, Start break starts the day with a break', async ({ page }) => {
	await openApp(page, '/today');
	expect(await page.evaluate(() => window.__fake.day)).toBeNull();
	await page.getByRole('button', { name: 'Start break' }).click();
	await expect.poll(async () => (await calls(page, 'start_day')).length).toBe(1);
	expect((await fakeTimer(page))?.isBreak).toBe(true);
	expect((await calls(page, 'pause_timer')).length).toBe(0);
});

test('the break box sits in the bottom bar between Start day and the timeline, clear of the board', async ({
	page
}) => {
	await openApp(page, '/today');
	const box = page.getByTestId('break-box');
	// Make the columns taller than their panel so that they scroll.
	const scroller = page.locator('div.overflow-y-auto').filter({ has: column(page, 'Todo') });
	await scroller.evaluate((el) => {
		const spacer = document.createElement('div');
		spacer.style.height = '3000px';
		el.appendChild(spacer);
	});
	const before = (await box.boundingBox())!;
	await scroller.evaluate((el) => (el.scrollTop = 1500));
	expect(await scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
	const after = (await box.boundingBox())!;
	expect(after).toEqual(before);

	// After the Start day pill, before the timeline, below the board.
	const pill = (await page.getByRole('button', { name: 'Start day' }).boundingBox())!;
	const strip = (await timelineStrip(page).boundingBox())!;
	const board = (await scroller.boundingBox())!;
	expect(after.x).toBeGreaterThanOrEqual(pill.x + pill.width);
	expect(after.x + after.width).toBeLessThanOrEqual(strip.x);
	expect(after.y).toBeGreaterThanOrEqual(board.y + board.height);
});

test('the day pill and the break box keep their size in every state; on a break the cup steams', async ({
	page
}) => {
	await openApp(page, '/today');
	const box = page.getByTestId('break-box');
	const pill = page.getByRole('button', { name: /^(Start|Stop) day$/ });
	const sizes = async () => {
		const [p, b] = [(await pill.boundingBox())!, (await box.boundingBox())!];
		return [p.width, p.height, b.width, b.height].map(Math.round);
	};
	const cupWisps = page.getByTestId('break-cup').locator('path.wisp');

	expect(await sizes()).toEqual([136, 48, 168, 48]);
	await expect(cupWisps).toHaveCount(0);

	await page.getByRole('button', { name: 'Start day' }).click(); // the day starts on a break
	await expect(box).toHaveAccessibleName('On a break');
	await expect(cupWisps).toHaveCount(2);
	await expect(box).toHaveAttribute('aria-disabled', 'true');
	expect(await sizes()).toEqual([136, 48, 168, 48]);

	await taskCard(page, 'Review pull requests').getByRole('button', { name: 'Start timer' }).click();
	await expect(cupWisps).toHaveCount(0);
	expect(await sizes()).toEqual([136, 48, 168, 48]);
});

test('short breaks are dots on a continuous bar: hover text, moved not resized, a segment when zoomed in', async ({
	page
}) => {
	const today = localDateKey();
	const fixture = seedFixture(today);
	// A long task 07:00–10:00 cut by a 1-minute break at 08:00 and a 3-minute one at 09:00; free time after.
	fixture.tasks = [
		trackedTask(fixture, today, {
			id: 'long',
			title: 'Long task',
			tagIds: ['tag-work'],
			spans: [
				['07:00', '08:00'],
				['08:01', '09:00'],
				['09:03', '10:00']
			]
		}),
		trackedTask(fixture, today, {
			id: 'brk',
			title: 'Break',
			tagIds: [BREAK_TAG_ID],
			spans: [
				['08:00', '08:01'],
				['09:00', '09:03']
			]
		})
	];
	await openApp(page, '/today', { fixture });
	const strip = timelineStrip(page);

	// At fit: two dots, no break segments, the bar's title drawn once.
	await expect(strip.getByTestId('timeline-break-dot')).toHaveCount(2);
	await expect(strip.getByRole('link', { name: /^Break · / })).toHaveCount(0);
	await expect(strip.getByText('Long task', { exact: true })).toHaveCount(1);
	await shot(page, 'break-dots-fit');

	// Hover text, and no resize handles on a dot.
	const dot = strip.getByRole('link', { name: 'Break 08:00, 1m' });
	await dot.hover();
	await expect(page.getByRole('tooltip')).toHaveText('Break 08:00, 1m');
	await expect(strip.getByRole('separator', { name: /of Break,/ })).toHaveCount(0);

	// Zoomed in all the way, the 3-minute break is wide enough for a label: its own segment.
	const zoomIn = page.getByRole('button', { name: 'Zoom in' });
	for (let i = 0; i < 20 && (await zoomIn.isEnabled()); i++) await zoomIn.click();
	await expect(strip.getByRole('link', { name: /^Break · 09:00–09:03/ })).toHaveCount(1);
	await expect(strip.getByRole('link', { name: 'Break 09:00, 3m' })).toHaveCount(0);
	// The 1-minute break is still a dot at the closest zoom (20 px, no room for a label).
	await expect(strip.getByRole('link', { name: 'Break 08:00, 1m' })).toHaveCount(1);
	await page.getByRole('button', { name: 'Fit the day' }).click();

	// Moved like a block: it follows the pointer and, dropped inside another piece of the bar, takes time from it (splitting it).
	const last = (await strip.getByRole('link', { name: /^Long task · 09:03–10:00/ }).boundingBox())!;
	const d = (await dot.boundingBox())!;
	await dragBy(page, dot, last.x + last.width / 2 - (d.x + d.width / 2), { steps: 10 });
	await expect.poll(async () => (await calls(page, 'move_stretch')).length).toBe(1);
	expect((await calls(page, 'move_stretch'))[0].args.steal).toBe(true);
	await expect
		.poll(async () =>
			(await fakeTask(page, 'brk')).stretches.some((s) => clockOf(s.start) === '08:00')
		)
		.toBe(false);
});
