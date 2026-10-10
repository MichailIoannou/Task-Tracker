import { expect, test, type Page } from '@playwright/test';
import { calls, expectNoHorizontalOverflow, openApp, shot } from '../helpers';

const strip = (page: Page) => page.getByRole('list', { name: /^Timeline of/ });

test('the task page shows its own blocks in colour and everything else merged in grey', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/task/task-notes');
	const list = strip(page);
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
	// Nothing navigates, only the two focused blocks have handles.
	await expect(list.getByRole('link')).toHaveCount(0);
	await expect(list.getByRole('separator')).toHaveCount(4);
	await shot(page, 'task-timeline');
});

test('an edge dragged into a grey neighbour stops at its edge and takes nothing', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/task/task-notes');
	const list = strip(page);
	const block = list.getByRole('group', { name: 'Design notes · 08:15–09:00 · 45m' });
	const pxPerMin = (await block.boundingBox())!.width / 45;
	const drag = async (name: string, minutes: number) => {
		const box = (await list.getByRole('separator', { name }).boundingBox())!;
		const x = box.x + box.width / 2;
		const y = box.y + box.height / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + minutes * pxPerMin, y, { steps: 6 });
		await page.mouse.up();
	};
	await drag('End of Design notes, 09:00', -15);
	await expect(list.getByRole('group', { name: 'Design notes · 08:15–08:45 · 30m' })).toBeVisible();
	// 40 minutes right would be well inside the Break: it stops where the Break starts.
	await drag('End of Design notes, 08:45', 40);
	await expect(list.getByRole('group', { name: 'Design notes · 08:15–09:00 · 45m' })).toBeVisible();
	const secs = (title: string) =>
		page.evaluate(
			(t) => (window as any).__fake.tasks.find((k: any) => k.title === t).trackedSecs,
			title
		);
	expect(await secs('Break')).toBe(900);
	expect(await secs('Design notes')).toBe(4500);
	expect((await calls(page, 'resize_stretch')).every((c) => c.args.steal === false)).toBe(true);
});

test('a grey block cannot be dragged', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/task/task-notes');
	const grey = strip(page).getByTestId('timeline-other').nth(1);
	const b = (await grey.boundingBox())!;
	const y = b.y + b.height / 2;
	await page.mouse.move(b.x + b.width / 2, y);
	await page.mouse.down();
	await page.mouse.move(b.x + b.width / 2 + 40, y, { steps: 6 });
	await page.mouse.up();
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
	await expect(strip(page)).toBeVisible();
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
	const list = strip(page);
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
	const todayWidth = (await strip(page).boundingBox())!.width;
	// Open the task from its block on the Today strip, then zoom its own strip with the wheel.
	await page.getByRole('link', { name: /^Design notes · 08:15–09:00/ }).click();
	await expect(page).toHaveURL(/\/task\/task-notes$/);
	await expect(strip(page)).toBeVisible();
	const focusBox = (await strip(page).boundingBox())!;
	await page.mouse.move(focusBox.x + focusBox.width / 2, focusBox.y + focusBox.height / 2);
	await page.mouse.wheel(0, -300);
	await expect
		.poll(async () => (await strip(page).boundingBox())!.width)
		.toBeGreaterThan(focusBox.width + 100);
	// Back on Today the strip is as zoomed as it was.
	await page.getByRole('link', { name: 'Today', exact: true }).first().click();
	await expect(strip(page)).toHaveAccessibleName("Timeline of today's tracked time");
	expect(Math.round((await strip(page).boundingBox())!.width)).toBe(Math.round(todayWidth));
});
