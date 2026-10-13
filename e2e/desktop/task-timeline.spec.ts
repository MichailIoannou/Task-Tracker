import { expect, test } from '@playwright/test';
import {
	dragBy,
	calls,
	dragHandleBy,
	expectNoHorizontalOverflow,
	fakeTask,
	localDateKey,
	openApp,
	pxPerMin,
	shot,
	taskStrip
} from '../helpers';
import { seedFixture } from '../fake-backend';


test('the task page shows its own blocks in colour and everything else merged in grey', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/task/task-notes');
	const list = taskStrip(page);
	await expect(list.getByRole('group')).toHaveText(['Design notes', 'Design notes']);
	await expect(list.getByRole('group').first()).toHaveAccessibleName(
		'Design notes · 08:15–09:00 · 45m'
	);
	// Morning email 08:00–08:15, Break 09:00–09:15, and Fix the flaky sync + Buy groceries merged.
	const others = list.getByTestId('timeline-other');
	await expect(others).toHaveCount(3);
	await expect(others.nth(0).getByRole('img')).toHaveAccessibleName(
		'Other tracked time 08:00–08:15'
	);
	await expect(others.nth(2).getByRole('img')).toHaveAccessibleName(
		'Other tracked time 09:45–11:00'
	);
	for (const o of await others.all()) await expect(o).toHaveText('');
	// Nothing navigates; the task's own two blocks have their edge handles, the grey ones none.
	await expect(list.getByRole('link')).toHaveCount(0);
	await expect(list.getByRole('separator')).toHaveCount(4);
	await shot(page, 'task-timeline');
});

test('an edge dragged into a grey neighbour stops at its edge and takes nothing', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/task/task-notes');
	const list = taskStrip(page);
	const block = list.getByRole('group', { name: 'Design notes · 08:15–09:00 · 45m' });
	const ppm = await pxPerMin(block, 45);
	const drag = (name: string, minutes: number) =>
		dragHandleBy(page, list.getByRole('separator', { name }), minutes, ppm);
	await drag('End of Design notes, 09:00', -15);
	await expect(list.getByRole('group', { name: 'Design notes · 08:15–08:45 · 30m' })).toBeVisible();
	// 40 minutes right would be well inside the Break: it stops where the Break starts.
	await drag('End of Design notes, 08:45', 40);
	await expect(list.getByRole('group', { name: 'Design notes · 08:15–09:00 · 45m' })).toBeVisible();
	const secs = async (title: string) => (await fakeTask(page, title)).trackedSecs;
	expect(await secs('Break')).toBe(900);
	expect(await secs('Design notes')).toBe(4500);
	expect((await calls(page, 'resize_stretch')).every((c) => c.args.steal === false)).toBe(true);
});

test('a grey block cannot be dragged', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/task/task-notes');
	const grey = taskStrip(page).getByTestId('timeline-other').nth(1);
	const b = (await grey.boundingBox())!;
	await dragBy(page, grey, 40);
	expect(await calls(page, 'move_stretch')).toHaveLength(0);
	expect(await calls(page, 'swap_stretches')).toHaveLength(0);
	expect(await calls(page, 'resize_stretch')).toHaveLength(0);
	expect((await grey.boundingBox())!.x).toBe(b.x);
});

test('a task without stretches has no timeline, and the strips fit a narrow window', async ({
	page
}) => {
	await page.setViewportSize({ width: 640, height: 800 });
	await openApp(page, '/task/task-notes');
	await expect(taskStrip(page)).toBeVisible();
	await expectNoHorizontalOverflow(page);
	await openApp(page, '/today');
	await page.getByRole('link', { name: 'Review pull requests' }).click();
	await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Review pull requests');
	await expect(page.getByRole('region', { name: 'Timeline' })).toHaveCount(0);
});

test('a plain wheel over a task-page strip zooms it around the pointer, and the page does not scroll', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/task/task-notes');
	const list = taskStrip(page);
	const box = (await list.boundingBox())!;
	const before = box.width;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.wheel(0, -300);
	await expect.poll(async () => (await list.boundingBox())!.width).toBeGreaterThan(before + 100);
	// the wheel over the strip is never handed to the page
	const prevented = await list.evaluate((el) => {
		const ev = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
		el.dispatchEvent(ev);
		return ev.defaultPrevented;
	});
	expect(prevented).toBe(true);
});

test("a task-page strip's zoom leaves the Today strip's zoom alone", async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/today');
	for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
	const todayWidth = (await taskStrip(page).boundingBox())!.width;
	// Open the task from its block on the Today strip, then zoom its own strip with the wheel.
	await page.getByRole('link', { name: /^Design notes · 08:15–09:00/ }).click();
	await expect(page.getByLabel('Task', { exact: true })).toBeVisible();
	const panel = page.getByLabel('Task', { exact: true });
	const pstrip = taskStrip(panel);
	await expect(pstrip).toBeVisible();
	const focusBox = (await pstrip.boundingBox())!;
	await page.mouse.move(focusBox.x + focusBox.width / 2, focusBox.y + focusBox.height / 2);
	await page.mouse.wheel(0, -300);
	await expect
		.poll(async () => (await pstrip.boundingBox())!.width)
		.toBeGreaterThan(focusBox.width + 100);
	// Back on Today the strip is as zoomed as it was.
	await page.keyboard.press('Escape');
	await expect(panel).toBeHidden();
	await expect(taskStrip(page)).toHaveAccessibleName("Timeline of today's tracked time");
	expect(Math.round((await taskStrip(page).boundingBox())!.width)).toBe(Math.round(todayWidth));
});

test("the task page's strip shows other tasks' planned time and edits its own planned end", async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	const today = localDateKey();
	const fixture = seedFixture(today);
	const task = (id: string) => fixture.tasks.find((t) => t.id === id)!;
	// Another task planned 12:00-13:00, Design notes planned 11:30-12:00 (it may not reach into the other).
	task('task-1').stretches.push({ start: `${today}T12:00:00`, end: `${today}T12:00:00`, planEnd: `${today}T13:00:00` });
	task('task-notes').stretches.push({ start: `${today}T11:30:00`, end: `${today}T11:30:00`, planEnd: `${today}T11:45:00` });
	await openApp(page, '/task/task-notes', { fixture });
	const list = taskStrip(page);
	await expect(list.getByTestId('timeline-other-planned')).toHaveCount(1);
	// A minute a press, each one awaited (the handle is named by its time); two more than the room there is.
	for (let m = 45; m < 62; m++) {
		const at = m < 60 ? `11:${m}` : '12:00';
		await list.getByRole('separator', { name: `Planned end of Design notes, ${at}` }).focus();
		await page.keyboard.press('ArrowRight');
	}
	// Stops at the other task's planned start, 12:00.
	await expect(
		list.getByRole('separator', { name: 'Planned end of Design notes, 12:00' })
	).toBeVisible();
	expect(await calls(page, 'resize_planned_end')).not.toHaveLength(0);
});

test('the task timeline has no right-click menu and its end edge edits the tracked time directly', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/task/task-notes');
	const list = taskStrip(page);
	const block = list.getByRole('group', { name: 'Design notes · 08:15–09:00 · 45m' });
	await block.click({ button: 'right' });
	await expect(page.getByRole('menuitem')).toHaveCount(0);
	await list.getByRole('separator', { name: 'End of Design notes, 09:00' }).focus();
	await page.keyboard.press('ArrowLeft');
	await expect(list.getByRole('group', { name: /^Design notes · 08:15–08:59/ })).toBeVisible();
	expect(await calls(page, 'resize_stretch')).toHaveLength(1);
	expect(await calls(page, 'set_stretch_range')).toHaveLength(0);
});
