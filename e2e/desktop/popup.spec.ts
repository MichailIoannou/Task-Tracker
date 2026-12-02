import { expect, test, type Page } from '@playwright/test';
import { calls, emitTick, openApp } from '../helpers';

/** Puts a task on the clock by emitting the backend's timer-tick, as starting it in the main window would. */
async function startTimer(page: Page, taskId: string) {
	await emitTick(page, { taskId, plannedSecs: 3600, elapsedSecs: 600 });
	await expect(page.getByRole('button', { name: 'Add 15 minutes' })).toBeVisible();
}

test('while tracking, the second line is -15m, +15m, then the Start new task input', async ({
	page
}) => {
	await openApp(page, '/popup');
	await startTimer(page, 'task-1');

	const minus = page.getByRole('button', { name: 'Subtract 15 minutes' });
	const plus = page.getByRole('button', { name: 'Add 15 minutes' });
	const input = page.getByRole('textbox', { name: 'Start new task' });
	await expect(minus).toHaveText('-15m');
	await expect(plus).toHaveText('+15m');
	await expect(input).toBeVisible();

	// Left to right: -15m, +15m, then the input.
	const [m, p, i] = [
		await minus.boundingBox(),
		await plus.boundingBox(),
		await input.boundingBox()
	];
	expect(m!.x).toBeLessThan(p!.x);
	expect(p!.x).toBeLessThan(i!.x);
});

test('+15m adds a quarter hour to the running task', async ({ page }) => {
	await openApp(page, '/popup');
	await startTimer(page, 'task-1');
	await page.getByRole('button', { name: 'Add 15 minutes' }).click();

	const updates = await calls(page, 'update_task');
	expect(updates.at(-1)!.args.task).toMatchObject({ id: 'task-1', duration: 1.25 });
});

test('a task in overtime still offers -15m and +15m, and +15m extends it', async ({ page }) => {
	await openApp(page, '/popup');
	await emitTick(page, { taskId: 'task-1', plannedSecs: 3600, elapsedSecs: 7200 });
	await expect(page.getByRole('button', { name: 'Subtract 15 minutes' })).toBeVisible();
	await page.getByRole('button', { name: 'Add 15 minutes' }).click();

	const updates = await calls(page, 'update_task');
	expect(updates.at(-1)!.args.task).toMatchObject({ id: 'task-1', duration: 1.25 });
});

test('-15m takes a quarter hour off the running task', async ({ page }) => {
	await openApp(page, '/popup');
	await startTimer(page, 'task-1');
	await page.getByRole('button', { name: 'Subtract 15 minutes' }).click();

	const updates = await calls(page, 'update_task');
	expect(updates.at(-1)!.args.task).toMatchObject({ id: 'task-1', duration: 0.75 });
});

test('-15m is disabled once the running task is down to 15 minutes', async ({ page }) => {
	await openApp(page, '/popup');
	await startTimer(page, 'task-1');
	const minus = page.getByRole('button', { name: 'Subtract 15 minutes' });
	// task-1 is planned for an hour: three steps leave the 15-minute minimum.
	for (let i = 0; i < 3; i++) await minus.click();
	await expect(minus).toBeDisabled();
});

test('without a running task the second line is the input alone', async ({ page }) => {
	await openApp(page, '/popup');
	await expect(page.getByRole('textbox', { name: 'Start new task' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Add 15 minutes' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Subtract 15 minutes' })).toHaveCount(0);
});

test('the tag step after a new task shows the recent tags with no Done button', async ({
	page
}) => {
	await openApp(page, '/popup');
	await startTimer(page, 'task-1');

	const input = page.getByRole('textbox', { name: 'Start new task' });
	await input.fill('Write the release notes');
	await input.press('Enter');

	// The tags replace the input; they are toggled on the new task and need no "Done".
	await expect(page.getByRole('textbox', { name: 'Start new task' })).toHaveCount(0);
	const work = page.getByRole('button', { name: 'Work', exact: true });
	await expect(work).toBeVisible();
	await expect(page.getByRole('button', { name: 'Done tagging' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Done', exact: true })).toHaveCount(0);

	await work.click();
	await expect(work).toHaveAttribute('aria-pressed', 'true');
	const created = (await calls(page, 'create_task')).at(-1)!;
	expect(created.args.task).toMatchObject({ title: 'Write the release notes' });
});

test('the tag step has a search field: typing finds tags, Enter selects, several in a row', async ({
	page
}) => {
	await openApp(page, '/popup');
	await startTimer(page, 'task-1');
	const input = page.getByRole('textbox', { name: 'Start new task' });
	await input.fill('Search tags task');
	await input.press('Enter');

	const search = page.getByRole('textbox', { name: 'Search tags' });
	await expect(search).toBeVisible();
	await expect(search).toBeFocused();
	// Fewer recent tags make room for the field.
	expect(await page.locator('button[aria-pressed]').count()).toBeLessThanOrEqual(3);

	await page.keyboard.type('wor');
	await page.keyboard.press('Enter');
	await expect(search).toHaveValue('');
	await expect(page.getByRole('button', { name: 'Work', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(search).toBeFocused();
});

test('a tracked task with time left hides the popup 3 seconds after the last interaction, though the timer ticks every second', async ({
	page
}) => {
	await openApp(page, '/popup');
	// The backend's timer-tick arrives once a second while a task runs.
	await page.evaluate(() => {
		let elapsed = 600;
		setInterval(
			() =>
				window.__fake.emit('timer-tick', {
					taskId: 'task-1',
					plannedSecs: 3600,
					elapsedSecs: elapsed++,
					isBreak: false,
					resumeTaskId: null
				}),
			1000
		);
	});

	await expect
		.poll(async () => (await calls(page, 'plugin:window|hide')).length, { timeout: 10_000 })
		.toBeGreaterThan(0);
});

test('shortcuts: space pauses, -/+ change 15 minutes, a letter starts typing, Esc leaves typing', async ({
	page
}) => {
	await openApp(page, '/popup');
	await startTimer(page, 'task-1');
	const input = page.getByRole('textbox', { name: 'Start new task' });

	await page.keyboard.press('=');
	await expect
		.poll(async () => (await calls(page, 'update_task')).at(-1)?.args.task.duration)
		.toBe(1.25);
	await page.keyboard.press('_');
	await expect
		.poll(async () => (await calls(page, 'update_task')).at(-1)?.args.task.duration)
		.toBe(1);

	await page.keyboard.press('h');
	await expect(input).toBeFocused();
	await expect(input).toHaveValue('h');
	// Typing mode: space and - are text, not shortcuts.
	await page.keyboard.type(' -i');
	await expect(input).toHaveValue('h -i');
	expect((await calls(page, 'pause_timer')).length).toBe(0);

	await page.keyboard.press('Escape');
	await expect(input).not.toBeFocused();
	await expect(input).toHaveValue('');

	await page.keyboard.press(' ');
	await expect.poll(async () => (await calls(page, 'pause_timer')).length).toBe(1);
});

test('during a break with a task to return to, the dot resumes it; a break with none has a plain dot', async ({
	page
}) => {
	await openApp(page, '/popup');
	const tick = (resumeTaskId: string | null) =>
		page.evaluate(
			(resumeTaskId) =>
				window.__fake.emit('timer-tick', {
					taskId: 'brk',
					plannedSecs: 0,
					elapsedSecs: 60,
					isBreak: true,
					resumeTaskId
				}),
			resumeTaskId
		);

	await tick(null);
	await expect(page.getByRole('img', { name: 'Not tracking' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Resume timer' })).toHaveCount(0);

	await tick('task-1');
	await page.getByRole('button', { name: 'Resume timer' }).click();
	await expect.poll(async () => (await calls(page, 'resume_timer')).length).toBe(1);
});
