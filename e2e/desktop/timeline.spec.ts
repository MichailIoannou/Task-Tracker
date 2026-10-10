import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalOverflow, openApp, shot } from '../helpers';

test('the timeline shows a block per stretch of today', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/today');
	const strip = page.getByRole('list', { name: /timeline/i });
	await expect(strip).toBeVisible();
	await expect(strip.getByRole('link')).toHaveCount(6);
	await expect(strip.getByRole('link', { name: 'Design notes · 08:15–09:00 · 45m' })).toBeVisible();
	await expect(strip.getByRole('link', { name: /^Break · 09:00–09:15/ })).toBeVisible();
	await shot(page, 'today-timeline');
});

test('a block opens its task', async ({ page }) => {
	await openApp(page, '/today');
	await page.getByRole('link', { name: /^Buy groceries · / }).click();
	await expect(page).toHaveURL(/\/task\/task-/);
});

test('the timeline does not overflow a narrow window', async ({ page }) => {
	await page.setViewportSize({ width: 640, height: 480 });
	await openApp(page, '/today');
	await expect(page.getByRole('list', { name: /timeline/i })).toBeVisible();
	await expectNoHorizontalOverflow(page);
});

test('dragging a right handle left shortens the block and the task', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/today');
	const strip = page.getByRole('list', { name: /timeline/i });
	// Design notes 08:15–09:00 (45m); the next block, Break 09:00–09:15, stays put.
	const block = strip.getByRole('link', { name: 'Design notes · 08:15–09:00 · 45m' });
	await block.hover();
	const handle = strip.getByRole('separator', { name: 'End of Design notes, 09:00' });
	const pxPerMin = (await block.boundingBox())!.width / 45; // the scale depends on the time of day
	const box = (await handle.boundingBox())!;
	const y = box.y + box.height / 2;
	const x = box.x + box.width / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x - 5 * pxPerMin, y, { steps: 5 });
	await expect(page.getByTestId('timeline-drag-label')).toHaveText('08:55');
	await page.mouse.up();
	await expect(strip.getByRole('link', { name: 'Design notes · 08:15–08:55 · 40m' })).toBeVisible();
	const notes = await page.evaluate(() => {
		const t = (window as any).__fake.tasks.find((k: any) => k.id === 'task-notes');
		return t.trackedSecs;
	});
	expect(notes).toBe(4500 - 300);
	// The keyboard goes to the previous / next stop (5 minutes here).
	await strip.getByRole('separator', { name: 'End of Design notes, 08:55' }).focus();
	await page.keyboard.press('ArrowLeft');
	await expect(strip.getByRole('link', { name: /^Design notes · 08:15–08:50/ })).toBeVisible();
});

test("the first block's start can go earlier, and the block follows", async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/today');
	const strip = page.getByRole('list', { name: /timeline/i });
	// Design notes 08:15–09:00 is the first block of the day: nothing stops its start on the left.
	await strip.getByRole('separator', { name: 'Start of Design notes, 08:15' }).focus();
	await page.keyboard.press('ArrowLeft');
	await expect(strip.getByRole('link', { name: /^Design notes · 08:10–09:00/ })).toBeVisible();
});

test("dragging the first block's start left past the strip's edge moves the day's start", async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/today');
	const strip = page.getByRole('list', { name: /timeline/i });
	const block = strip.getByRole('link', { name: /^Design notes · 08:15–09:00/ });
	const pxPerMin = (await block.boundingBox())!.width / 45;
	await block.hover();
	const box = (await strip
		.getByRole('separator', { name: 'Start of Design notes, 08:15' })
		.boundingBox())!;
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	// 60 minutes left is far more than the room there is to the left of the strip: 07:15.
	await page.mouse.move(x - 60 * pxPerMin, y, { steps: 8 });
	await expect(page.getByTestId('timeline-drag-label')).toHaveText('07:15');
	await page.mouse.up();
	await expect(strip.getByRole('link', { name: /^Design notes · 07:15–09:00/ })).toBeVisible();
});

test('a dragged edge snaps to the 5 minutes', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/today');
	const strip = page.getByRole('list', { name: /timeline/i });
	const block = strip.getByRole('link', { name: 'Design notes · 08:15–09:00 · 45m' });
	const pxPerMin = (await block.boundingBox())!.width / 45;
	await block.hover();
	const box = (await strip
		.getByRole('separator', { name: 'End of Design notes, 09:00' })
		.boundingBox())!;
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	// 7 minutes left is 08:53, which snaps to 08:55.
	await page.mouse.move(x - 7 * pxPerMin, y, { steps: 5 });
	await expect(page.getByTestId('timeline-drag-label')).toHaveText('08:55');
	await page.mouse.up();
	await expect(strip.getByRole('link', { name: 'Design notes · 08:15–08:55 · 40m' })).toBeVisible();
});

test('dragging a block into free time moves it, keeping its length and tracked time', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/today');
	const strip = page.getByRole('list', { name: /timeline/i });
	// Buy groceries 10:30–11:00 has free time after it, up to now.
	const block = strip.getByRole('link', { name: 'Buy groceries · 10:30–11:00 · 30m' });
	const b = (await block.boundingBox())!;
	const pxPerMin = b.width / 30;
	const y = b.y + b.height / 2;
	const tracked = () =>
		page.evaluate(
			() => (window as any).__fake.tasks.find((k: any) => k.title === 'Buy groceries').trackedSecs
		);
	const before = await tracked();
	await page.mouse.move(b.x + b.width / 2, y);
	await page.mouse.down();
	await page.mouse.move(b.x + b.width / 2 + 10 * pxPerMin, y, { steps: 8 });
	await expect(page.getByTestId('timeline-drag-label')).toHaveText('10:40–11:10');
	await page.mouse.up();
	await expect(page).toHaveURL(/\/today/);
	await expect(
		strip.getByRole('link', { name: 'Buy groceries · 10:40–11:10 · 30m' })
	).toBeVisible();
	expect(await tracked()).toBe(before);
});

test('dragging a block onto another switches their places', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/today');
	const strip = page.getByRole('list', { name: /timeline/i });
	// Morning email triage 08:00–08:15 and Design notes 08:15–09:00 are neighbours.
	const first = strip.getByRole('link', { name: /^Morning email triage · 08:00–08:15/ });
	const second = strip.getByRole('link', { name: /^Design notes · 08:15–09:00/ });
	const a = (await first.boundingBox())!;
	const b = (await second.boundingBox())!;
	const y = a.y + a.height / 2;
	await page.mouse.move(a.x + a.width / 2, y);
	await page.mouse.down();
	await page.mouse.move(b.x + b.width / 2, y, { steps: 8 });
	await page.mouse.up();
	await expect(page).toHaveURL(/\/today/);
	// Design notes (45m) now comes first, the triage (15m) after it.
	await expect(strip.getByRole('link', { name: /^Design notes · 08:00–08:45/ })).toBeVisible();
	await expect(
		strip.getByRole('link', { name: /^Morning email triage · 08:45–09:00/ })
	).toBeVisible();
});

const scrollerOf = (page: Page) =>
	page
		.getByRole('list', { name: /timeline/i })
		.locator('xpath=ancestor::div[contains(@class,"overflow-x-auto")][1]');
const metrics = (page: Page) =>
	scrollerOf(page).evaluate((el) => ({
		scrollWidth: el.scrollWidth,
		clientWidth: el.clientWidth,
		scrollLeft: el.scrollLeft
	}));

test('at fit the day fills the strip, "+" zooms in and scrolls inside it, "fit" restores', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/today');
	const strip = page.getByRole('list', { name: /timeline/i });
	const scroller = scrollerOf(page);
	// The first block sits at the strip's left edge, and the blocks run to the pinned 11:30 now marker.
	const box = (await scroller.boundingBox())!;
	const first = (await strip.getByRole('link').first().boundingBox())!;
	const now = (await page.getByTestId('timeline-now').boundingBox())!;
	expect(Math.abs(first.x - box.x)).toBeLessThan(6); // no empty time before the first block
	expect(box.x + box.width - (now.x + now.width / 2)).toBeLessThan(3);
	let m = await metrics(page);
	expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth);

	await page.getByRole('button', { name: 'Zoom in' }).click();
	m = await metrics(page);
	expect(m.scrollWidth).toBeGreaterThan(m.clientWidth * 1.4);
	await expectNoHorizontalOverflow(page);
	// "now" stays in view at the right end
	expect(m.scrollLeft + m.clientWidth).toBeGreaterThanOrEqual(m.scrollWidth - 2);

	await page.getByRole('button', { name: 'Fit the day' }).click();
	m = await metrics(page);
	expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth);
	await expectNoHorizontalOverflow(page);
});

for (const ctrl of [true, false]) {
	test(`${ctrl ? 'Ctrl + wheel' : 'wheel'} zooms around the pointer`, async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await openApp(page, '/today');
		const strip = page.getByRole('list', { name: /timeline/i });
		const block = strip.getByRole('link', { name: /^Design notes · 08:15–09:00/ });
		const b = (await block.boundingBox())!;
		await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
		if (ctrl) await page.keyboard.down('Control');
		await page.mouse.wheel(0, -300);
		if (ctrl) await page.keyboard.up('Control');
		await expect
			.poll(async () => {
				const m = await metrics(page);
				return m.scrollWidth > m.clientWidth;
			})
			.toBe(true);
		await expectNoHorizontalOverflow(page);
		// the time under the pointer stays under it
		const a = (await block.boundingBox())!;
		const px = b.x + b.width / 2;
		expect(a.x).toBeLessThan(px);
		expect(a.x + a.width).toBeGreaterThan(px);
	});
}

test('a horizontal wheel or Shift + wheel scrolls the zoomed strip, and the page never scrolls under it', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/today');
	const strip = page.getByRole('list', { name: /timeline/i });
	for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
	// Zoomed in and pinned to "now", the early blocks are off-screen: point at the middle of the viewport.
	const viewport = (await scrollerOf(page).boundingBox())!;
	await page.mouse.move(viewport.x + viewport.width / 2, viewport.y + viewport.height / 2);
	const start = (await metrics(page)).scrollLeft;
	expect(start).toBeGreaterThan(100);

	// a horizontal wheel (trackpad swipe) scrolls left
	await page.mouse.wheel(-400, 0);
	await expect.poll(async () => (await metrics(page)).scrollLeft).toBeLessThan(start - 100);
	const afterSwipe = (await metrics(page)).scrollLeft;

	// Shift + wheel scrolls right
	await page.keyboard.down('Shift');
	await page.mouse.wheel(0, 300);
	await page.keyboard.up('Shift');
	await expect.poll(async () => (await metrics(page)).scrollLeft).toBeGreaterThan(afterSwipe + 100);

	// the wheel over the strip is never handed to the page
	const prevented = await scrollerOf(page).evaluate((el) => {
		const ev = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
		el.dispatchEvent(ev);
		return ev.defaultPrevented;
	});
	expect(prevented).toBe(true);
	await expectNoHorizontalOverflow(page);
});

test('resizing works while zoomed in and scrolled', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/today');
	const strip = page.getByRole('list', { name: /timeline/i });
	for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
	await scrollerOf(page).evaluate((el) => (el.scrollLeft = 300));
	const m = await metrics(page);
	expect(m.scrollLeft).toBeGreaterThan(100);
	const block = strip.getByRole('link', { name: 'Design notes · 08:15–09:00 · 45m' });
	const pxPerMin = (await block.boundingBox())!.width / 45;
	await block.hover();
	const handle = strip.getByRole('separator', { name: 'End of Design notes, 09:00' });
	const box = (await handle.boundingBox())!;
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x - 10 * pxPerMin, y, { steps: 5 });
	await expect(page.getByTestId('timeline-drag-label')).toHaveText('08:50');
	await page.mouse.up();
	await expect(strip.getByRole('link', { name: 'Design notes · 08:15–08:50 · 35m' })).toBeVisible();
});

test('dragging an end across a whole neighbour consumes it', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openApp(page, '/today');
	const strip = page.getByRole('list', { name: /timeline/i });
	await expect(strip.getByRole('link')).toHaveCount(6);
	// Break 09:00–09:15 is followed by Design notes' second stretch 09:15–09:45 (30m).
	const block = strip.getByRole('link', { name: /^Break · 09:00–09:15/ });
	const pxPerMin = (await block.boundingBox())!.width / 15;
	await block.hover();
	const box = (await strip.getByRole('separator', { name: 'End of Break, 09:15' }).boundingBox())!;
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + 30 * pxPerMin, y, { steps: 8 });
	await expect(page.getByTestId('timeline-drag-label')).toHaveText('09:45');
	// While dragging the consumed block is gone ...
	await expect(strip.getByRole('link')).toHaveCount(5);
	// ... and back when the drag returns into free time before it.
	await page.mouse.move(x + 3 * pxPerMin, y, { steps: 8 });
	await expect(strip.getByRole('link')).toHaveCount(6);
	await page.mouse.move(x + 30 * pxPerMin, y, { steps: 8 });
	await expect(strip.getByRole('link')).toHaveCount(5);
	await page.mouse.up();
	await expect(strip.getByRole('link', { name: /^Break · 09:00–09:45/ })).toBeVisible();
	await expect(strip.getByRole('link')).toHaveCount(5);
	const notes = await page.evaluate(() => {
		const t = (window as any).__fake.tasks.find((k: any) => k.id === 'task-notes');
		return { tracked: t.trackedSecs, stretches: t.stretches.length };
	});
	// 45m + 30m before; the consumed 30m are gone, the task stays with its first stretch.
	expect(notes).toEqual({ tracked: 4500 - 1800, stretches: 1 });
});
