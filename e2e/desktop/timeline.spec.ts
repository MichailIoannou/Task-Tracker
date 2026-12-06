import { expect, test, type Page } from '@playwright/test';
import {
	dragBy,
	dragHandleBy,
	addStretch,
	trackedTask,
	pxPerMin,
	calls,
	emitTick,
	fakeTask,
	expectNoHorizontalOverflow,
	localDateKey,
	openApp,
	shot,
	timelineStrip
} from '../helpers';
import { BREAK_TAG_ID, seedFixture } from '../fake-backend';

test('the timeline shows a block per stretch of today', async ({ page }) => {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	await expect(strip).toBeVisible();
	await expect(strip.getByRole('link')).toHaveCount(6);
	await expect(strip.getByRole('link', { name: 'Design notes · 08:15–09:00 · 45m' })).toBeVisible();
	await expect(strip.getByRole('link', { name: /^Break · 09:00–09:15/ })).toBeVisible();
	await shot(page, 'today-timeline');
});

test('a block opens its task', async ({ page }) => {
	await openApp(page, '/today');
	await page.getByRole('link', { name: /^Buy groceries · / }).click();
	await expect(page.getByLabel('Task', { exact: true })).toBeVisible();
});

test('the timeline does not overflow a narrow window', async ({ page }) => {
	await page.setViewportSize({ width: 640, height: 480 });
	await openApp(page, '/today');
	await expect(timelineStrip(page)).toBeVisible();
	await expectNoHorizontalOverflow(page);
});

test('dragging a right handle left shortens the block and the task', async ({ page }) => {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	// Design notes 08:15–09:00 (45m); the next block, Break 09:00–09:15, stays put.
	const block = strip.getByRole('link', { name: 'Design notes · 08:15–09:00 · 45m' });
	await block.hover();
	const handle = strip.getByRole('separator', { name: 'End of Design notes, 09:00' });
	const ppm = await pxPerMin(block, 45);
	await dragHandleBy(page, handle, -5, ppm, { release: false });
	await expect(page.getByTestId('timeline-drag-label')).toHaveText('08:55');
	await page.mouse.up();
	await expect(strip.getByRole('link', { name: 'Design notes · 08:15–08:55 · 40m' })).toBeVisible();
	expect((await fakeTask(page, 'task-notes')).trackedSecs).toBe(4500 - 300);
	// The keyboard goes to the previous / next stop (a minute here).
	await strip.getByRole('separator', { name: 'End of Design notes, 08:55' }).focus();
	await page.keyboard.press('ArrowLeft');
	await expect(strip.getByRole('link', { name: /^Design notes · 08:15–08:54/ })).toBeVisible();
});

test("a resized block's task keeps its plan, raised to its tracked time when that grows past it", async ({
	page
}) => {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	// Buy groceries 10:30–11:00 (0:30 of 0:30), free time after it; now is 11:30.
	const card = page
		.locator('main')
		.getByRole('link', { name: 'Buy groceries', exact: true })
		.locator('../..');
	await expect(card).toContainText('0:30 of 0:30');
	// A minute a press: each one is awaited, the handle being named by its time.
	const step = async (key: 'ArrowLeft' | 'ArrowRight', from: number, to: number) => {
		const dir = to > from ? 1 : -1;
		for (let m = from; m !== to; m += dir) {
			const at = `11:${String(m).padStart(2, '0')}`;
			await strip.getByRole('separator', { name: `End of Buy groceries, ${at}` }).focus();
			await page.keyboard.press(key);
		}
	};
	await step('ArrowRight', 0, 1);
	await expect(strip.getByRole('link', { name: /^Buy groceries · 10:30–11:01/ })).toBeVisible();
	await step('ArrowRight', 1, 10);
	await expect(strip.getByRole('link', { name: /^Buy groceries · 10:30–11:10/ })).toBeVisible();
	// 40 minutes, past the plan: raised to exactly 0:40 of 0:40, not 0:40 of 0:45.
	await expect(card).toContainText('0:40 of 0:40');
	await step('ArrowLeft', 10, 5);
	await expect(strip.getByRole('link', { name: /^Buy groceries · 10:30–11:05/ })).toBeVisible();
	// 35 minutes: the plan stays (the rest is planned time off the timeline).
	await expect(card).toContainText('0:35 of 0:40');
});

test("the first block's start can go earlier, and the block follows", async ({ page }) => {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	// Design notes 08:15–09:00 is the first block of the day: nothing stops its start on the left.
	await strip.getByRole('separator', { name: 'Start of Design notes, 08:15' }).focus();
	await page.keyboard.press('ArrowLeft');
	await expect(strip.getByRole('link', { name: /^Design notes · 08:14–09:00/ })).toBeVisible();
});

test('a dragged start stays inside the strip, and holding it at the left edge expands the day', async ({
	page
}) => {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	const block = strip.getByRole('link', { name: /^Design notes · 08:15–09:00/ });
	const ppm = await pxPerMin(block, 45);
	await block.hover();
	const handle = strip.getByRole('separator', { name: 'Start of Design notes, 08:15' });
	// The strip starts at 08:15: 60 minutes left of it there is nothing to drag to yet.
	await dragHandleBy(page, handle, -60, ppm, { release: false });
	const label = page.getByTestId('timeline-drag-label');
	// Every 0.5 s held there the strip shows a quarter hour more, and the edge follows to its start.
	// Poll for the change instead of sleeping a fixed time, so a slow (loaded) run still passes.
	let held = '08:15';
	await expect
		.poll(async () => (held = (await label.textContent())!), { timeout: 15_000 })
		.not.toBe('08:15');
	expect(held).toMatch(/^0[0-8]:(00|15|30|45)$/);
	await expect
		.poll(async () => (await label.textContent())! < held, { timeout: 15_000 })
		.toBe(true);
	await page.mouse.up();
	const start = await strip
		.getByRole('link', { name: /^Design notes · / })
		.first()
		.getAttribute('aria-label');
	expect(start).toMatch(/^Design notes · 0[0-7]:(00|15|30|45)–09:00/);
});

test("holding a dragged planned end at the strip's right edge expands the day past its end", async ({
	page
}) => {
	await openApp(page, '/today', { fixture: plannedFixture('12:00', '12:00', '13:00') });
	const strip = timelineStrip(page);
	const planned = strip.getByTestId('timeline-planned');
	// Planned 12:00–13:00, the last thing on the strip: its end is the strip's.
	const ppm = await pxPerMin(planned, 60);
	await planned.hover();
	const handle = strip.getByRole('separator', { name: 'Planned end of Design notes, 13:00' });
	await dragHandleBy(page, handle, 60, ppm, { release: false });
	const label = page.getByTestId('timeline-drag-label');
	let held = '13:00';
	await expect
		.poll(async () => (held = (await label.textContent())!), { timeout: 15_000 })
		.not.toBe('13:00');
	expect(held).toMatch(/^1[3-9]:(00|15|30|45)$/);
	await page.mouse.up();
	await expect(planned).toHaveAccessibleName(/^Design notes · 12:00–1[3-9]:(00|15|30|45)/);
});

test('a dragged edge snaps to the minute', async ({ page }) => {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	const block = strip.getByRole('link', { name: 'Design notes · 08:15–09:00 · 45m' });
	const ppm = await pxPerMin(block, 45);
	await block.hover();
	// 7.4 minutes left is 08:52:36, which snaps to 08:53.
	await dragHandleBy(
		page,
		strip.getByRole('separator', { name: 'End of Design notes, 09:00' }),
		-7.4,
		ppm,
		{ release: false }
	);
	await expect(page.getByTestId('timeline-drag-label')).toHaveText('08:53');
	await page.mouse.up();
	await expect(strip.getByRole('link', { name: 'Design notes · 08:15–08:53 · 38m' })).toBeVisible();
});

test('dragging a block into free time moves it, keeping its length and tracked time', async ({
	page
}) => {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	// Buy groceries 10:30–11:00 has free time after it, up to now.
	const block = strip.getByRole('link', { name: 'Buy groceries · 10:30–11:00 · 30m' });
	const b = (await block.boundingBox())!;
	const ppm = b.width / 30;
	const tracked = async () => (await fakeTask(page, 'Buy groceries')).trackedSecs;
	const before = await tracked();
	await dragBy(page, block, 10 * ppm, { steps: 8, release: false });
	await expect(page.getByTestId('timeline-drag-label')).toHaveText('10:40–11:10');
	await page.mouse.up();
	await expect(page).toHaveURL(/\/today/);
	await expect(
		strip.getByRole('link', { name: 'Buy groceries · 10:40–11:10 · 30m' })
	).toBeVisible();
	expect(await tracked()).toBe(before);
});

test('dragging a block into the middle of another splits it, never switches places', async ({
	page
}) => {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	// Morning email triage 08:00–08:15 and Design notes 08:15–09:00 are neighbours.
	const first = strip.getByRole('link', { name: /^Morning email triage · 08:00–08:15/ });
	const second = strip.getByRole('link', { name: /^Design notes · 08:15–09:00/ });
	const a = (await first.boundingBox())!;
	const b = (await second.boundingBox())!;
	const tracked = async () => (await fakeTask(page, 'Design notes')).trackedSecs;
	const before = await tracked();
	await dragBy(page, first, b.x + b.width / 2 - (a.x + a.width / 2), { steps: 8 });
	await expect(page).toHaveURL(/\/today/);
	await expect(
		strip.getByRole('link', { name: /^Morning email triage · 08:30–08:45/ })
	).toBeVisible();
	await expect(strip.getByRole('link', { name: /^Design notes · 08:15–08:30/ })).toBeVisible();
	await expect(strip.getByRole('link', { name: /^Design notes · 08:45–09:00/ })).toBeVisible();
	// Design notes gives up the quarter hour the triage took.
	expect(await tracked()).toBe(before - 900);
});

test('a break block drags like a task: into a block it splits it, past its end it lands there', async ({
	page
}) => {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	// Design notes 08:15–09:00 is followed by Break 09:00–09:15.
	const brk = strip.getByRole('link', { name: /^Break · 09:00–09:15/ });
	const notes = strip.getByRole('link', { name: /^Design notes · 08:15–09:00/ });
	const a = (await brk.boundingBox())!;
	const b = (await notes.boundingBox())!;
	const ppm = a.width / 15;
	await dragBy(page, brk, b.x + b.width / 2 - (a.x + a.width / 2), { steps: 8 });
	await expect(page).toHaveURL(/\/today/);
	const moved = strip.getByRole('link', { name: /^Break · 08:30–08:45/ });
	await expect(moved).toBeVisible();
	await expect(strip.getByRole('link', { name: /^Design notes · 08:15–08:30/ })).toBeVisible();
	await expect(strip.getByRole('link', { name: /^Design notes · 08:45–09:00/ })).toBeVisible();
	// Dragged on past the far end of Design notes' tail, it lands where it is dropped (no snapping
	// back), trimming the start of the next Design notes stretch (09:15–09:45).
	await dragBy(page, moved, 40 * ppm, { steps: 12 });
	await expect(strip.getByRole('link', { name: /^Break · 09:10–09:25/ })).toBeVisible();
	await expect(strip.getByRole('link', { name: /^Design notes · 08:45–09:00/ })).toBeVisible();
	await expect(strip.getByRole('link', { name: /^Design notes · 09:25–09:45/ })).toBeVisible();
});

const scrollerOf = (page: Page) =>
	timelineStrip(page).locator('xpath=ancestor::div[contains(@class,"overflow-x-auto")][1]');
const metrics = (page: Page) =>
	scrollerOf(page).evaluate((el) => ({
		scrollWidth: el.scrollWidth,
		clientWidth: el.clientWidth,
		scrollLeft: el.scrollLeft
	}));

test('at fit the day fills the strip, "+" zooms in and scrolls inside it, "fit" restores', async ({
	page
}) => {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	const scroller = scrollerOf(page);
	// The first block sits at the strip's left edge, and the blocks run to the pinned 11:30 now marker.
	const box = (await scroller.boundingBox())!;
	const first = (await strip.getByRole('link').first().boundingBox())!;
	const now = (await page.getByTestId('timeline-now').boundingBox())!;
	expect(Math.abs(first.x - box.x)).toBeLessThan(6); // no empty time before the first block
	expect(box.x + box.width - (now.x + now.width / 2)).toBeLessThan(3);
	let m = await metrics(page);
	expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth);
	const fitBox = (await strip.boundingBox())!;

	await page.getByRole('button', { name: 'Zoom in' }).click();
	m = await metrics(page);
	expect(m.scrollWidth).toBeGreaterThan(m.clientWidth * 1.4);
	await expectNoHorizontalOverflow(page);
	// "now" stays in view at the right end
	expect(m.scrollLeft + m.clientWidth).toBeGreaterThanOrEqual(m.scrollWidth - 2);
	// the scroll bar's space is reserved: the strip and the scroller do not move or grow when it appears
	expect((await strip.boundingBox())!.y).toBe(fitBox.y);
	expect((await scroller.boundingBox())!.height).toBe(box.height);

	await page.getByRole('button', { name: 'Fit the day' }).click();
	m = await metrics(page);
	expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth);
	await expectNoHorizontalOverflow(page);
	expect((await strip.boundingBox())!.y).toBe(fitBox.y);
});

for (const ctrl of [true, false]) {
	test(`${ctrl ? 'Ctrl + wheel' : 'wheel'} zooms around the pointer`, async ({ page }) => {
		await openApp(page, '/today');
		const strip = timelineStrip(page);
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
	await openApp(page, '/today');
	const strip = timelineStrip(page);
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
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
	await scrollerOf(page).evaluate((el) => (el.scrollLeft = 300));
	const m = await metrics(page);
	expect(m.scrollLeft).toBeGreaterThan(100);
	const block = strip.getByRole('link', { name: 'Design notes · 08:15–09:00 · 45m' });
	const ppm = await pxPerMin(block, 45);
	await block.hover();
	const handle = strip.getByRole('separator', { name: 'End of Design notes, 09:00' });
	await dragHandleBy(page, handle, -10, ppm, { release: false });
	await expect(page.getByTestId('timeline-drag-label')).toHaveText('08:50');
	await page.mouse.up();
	await expect(strip.getByRole('link', { name: 'Design notes · 08:15–08:50 · 35m' })).toBeVisible();
});

test('dragging an end across a whole neighbour consumes it', async ({ page }) => {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	await expect(strip.getByRole('link')).toHaveCount(6);
	// Break 09:00–09:15 is followed by Design notes' second stretch 09:15–09:45 (30m).
	const block = strip.getByRole('link', { name: /^Break · 09:00–09:15/ });
	const ppm = await pxPerMin(block, 15);
	await block.hover();
	const { x, y } = await dragHandleBy(
		page,
		strip.getByRole('separator', { name: 'End of Break, 09:15' }),
		30,
		ppm,
		{ release: false, steps: 8 }
	);
	await expect(page.getByTestId('timeline-drag-label')).toHaveText('09:45');
	// While dragging the consumed block is gone ...
	await expect(strip.getByRole('link')).toHaveCount(5);
	// ... and back when the drag returns into free time before it.
	await page.mouse.move(x + 3 * ppm, y, { steps: 8 });
	await expect(strip.getByRole('link')).toHaveCount(6);
	await page.mouse.move(x + 30 * ppm, y, { steps: 8 });
	await expect(strip.getByRole('link')).toHaveCount(5);
	await page.mouse.up();
	await expect(strip.getByRole('link', { name: /^Break · 09:00–09:45/ })).toBeVisible();
	await expect(strip.getByRole('link')).toHaveCount(5);
	const task = await fakeTask(page, 'task-notes');
	const notes = { tracked: task.trackedSecs, stretches: task.stretches.length };
	// 45m + 30m before; the consumed 30m are gone, the task stays with its first stretch.
	expect(notes).toEqual({ tracked: 4500 - 1800, stretches: 1 });
});

test('a planned segment shows outlined after the tracked blocks and stretches the strip', async ({
	page
}) => {
	await openApp(page, '/today', { fixture: plannedFixture('13:00', '13:00', '14:00') });
	const strip = timelineStrip(page);
	const planned = strip.getByTestId('timeline-planned');
	await expect(planned).toHaveCount(1);
	await expect(planned).toHaveAccessibleName('Design notes · 13:00–14:00 · 1h · planned');
	const list = (await strip.boundingBox())!;
	const box = (await planned.boundingBox())!;
	expect(box.width).toBeGreaterThan(10);
	expect(box.x + box.width).toBeLessThanOrEqual(list.x + list.width + 1);
});

test("the running task's time still to go is outlined after now and the strip reaches its planned end", async ({
	page
}) => {
	const fixture = seedFixture(localDateKey());
	const tracked = fixture.tasks.find((t) => t.id === 'task-1')!.trackedSecs;
	await openApp(page, '/today', { fixture });
	// 10 of 60 planned minutes run at 11:30: planned until 12:20.
	await emitTick(page, { taskId: 'task-1', plannedSecs: 3600, elapsedSecs: tracked + 600 });
	const strip = timelineStrip(page);
	const planned = strip.getByTestId('timeline-planned');
	await expect(planned).toHaveCount(1);
	await expect(planned).toHaveAccessibleName(/planned until 12:20$/);
	// All of it lies after now: the outline with only the faint fill, not the stronger one before now.
	await expect(planned.getByTestId('timeline-planned-fill')).toHaveCount(1);
	await expect(planned.getByTestId('timeline-planned-past')).toHaveCount(0);
	// One pill: the tracked part and the planned part meet with square corners.
	const trackedPart = strip.locator('a[data-task-id="task-1"]').last();
	const radius = (el: Element, prop: string) => getComputedStyle(el).getPropertyValue(prop);
	expect(await trackedPart.evaluate(radius, 'border-top-right-radius')).toBe('0px');
	expect(await trackedPart.evaluate(radius, 'border-bottom-right-radius')).toBe('0px');
	expect(await planned.evaluate(radius, 'border-top-left-radius')).toBe('0px');
	expect(await planned.evaluate(radius, 'border-bottom-left-radius')).toBe('0px');
	const box = (await planned.boundingBox())!;
	const now = (await page.getByTestId('timeline-now').boundingBox())!;
	const list = (await strip.boundingBox())!;
	expect(box.width).toBeGreaterThan(10);
	expect(box.x).toBeGreaterThanOrEqual(now.x - 2);
	expect(box.x + box.width).toBeCloseTo(list.x + list.width, -1);
	await shot(page, 'timeline-running-planned');
});

test("the running block's start keeps following a slow drag while the timer ticks", async ({
	page
}) => {
	const fixture = seedFixture(localDateKey());
	const tracked = fixture.tasks.find((t) => t.id === 'task-1')!.trackedSecs;
	await openApp(page, '/today', { fixture });
	// Running since 11:20, the clock being at 11:30.
	await emitTick(page, { taskId: 'task-1', plannedSecs: 3600, elapsedSecs: tracked + 600 });
	const strip = timelineStrip(page);
	const ppm = await pxPerMin(
		strip.getByRole('link', { name: 'Design notes · 08:15–09:00 · 45m' }),
		45
	);
	const handle = strip.getByRole('separator', { name: /^Start of .*, 11:20$/ });
	await handle.hover();
	const { x, y } = await dragHandleBy(page, handle, -5, ppm, { release: false });
	const label = page.getByTestId('timeline-drag-label');
	await expect(label).toHaveText('11:15');
	// The next ticks arrive a few milliseconds off the second, the button still down: the edge stays.
	for (const [n, late] of [7, -4, 11].entries()) {
		await page.clock.fastForward(1000 + late);
		await emitTick(page, { taskId: 'task-1', plannedSecs: 3600, elapsedSecs: tracked + 601 + n });
		await expect(label).toHaveText('11:15');
	}
	await page.mouse.move(x - 7 * ppm, y, { steps: 3 });
	await expect(label).toHaveText('11:13');
	await page.mouse.up();
	expect(await calls(page, 'resize_stretch')).toHaveLength(1);
});

test("the running task's time still to go stops at a planned segment after it", async ({
	page
}) => {
	const fixture = plannedFixture('12:00', '12:00', '13:00');
	const tracked = fixture.tasks.find((t) => t.id === 'task-1')!.trackedSecs;
	await openApp(page, '/today', { fixture });
	// Due at 12:20, with Design notes planned 12:00-13:00.
	await emitTick(page, { taskId: 'task-1', plannedSecs: 3600, elapsedSecs: tracked + 600 });
	const strip = timelineStrip(page);
	const due = strip
		.getByTestId('timeline-planned')
		.and(page.getByRole('img', { name: /planned until 12:20$/ }));
	const next = strip
		.getByTestId('timeline-planned')
		.and(page.getByRole('img', { name: /^Design notes · 12:00–13:00/ }));
	await expect(due).toHaveCount(1);
	await expect(next).toHaveCount(1);
	const a = (await due.boundingBox())!;
	const b = (await next.boundingBox())!;
	expect(a.width).toBeGreaterThan(10);
	expect(a.x + a.width).toBeLessThanOrEqual(b.x + 1);
	await shot(page, 'timeline-running-planned-next');
});

/** Today with Design notes given a stretch `start`-`end` planned on to `planEnd` (the clock is at 11:30). */
function plannedFixture(start: string, end: string, planEnd: string) {
	const today = localDateKey();
	const fixture = seedFixture(today);
	addStretch(fixture, today, 'task-notes', start, end, planEnd);
	return fixture;
}

test('the right edge of a planned segment moves only the planned end, by drag and by keyboard', async ({
	page
}) => {
	await openApp(page, '/today', { fixture: plannedFixture('12:00', '12:00', '13:00') });
	const strip = timelineStrip(page);
	const planned = strip.getByTestId('timeline-planned');
	await expect(planned).toHaveAccessibleName(/^Design notes · 12:00–13:00/);
	// A fully planned segment has no tracked edges: only the planned end has a handle.
	await expect(strip.getByRole('separator', { name: /^Planned end of Design notes/ })).toHaveCount(
		1
	);
	const ppm = await pxPerMin(planned, 60);
	await planned.hover();
	await dragHandleBy(
		page,
		strip.getByRole('separator', { name: 'Planned end of Design notes, 13:00' }),
		-30,
		ppm,
		{ release: false }
	);
	await expect(page.getByTestId('timeline-drag-label')).toHaveText('12:30');
	await page.mouse.up();
	await expect(planned).toHaveAccessibleName(/^Design notes · 12:00–12:30/);
	expect(await calls(page, 'resize_planned_end')).toHaveLength(1);
	// The keyboard moves it by a minute.
	await strip.getByRole('separator', { name: 'Planned end of Design notes, 12:30' }).focus();
	await page.keyboard.press('ArrowRight');
	await expect(planned).toHaveAccessibleName(/^Design notes · 12:00–12:31/);
	// Tracked time is untouched.
	const notes = (await fakeTask(page, 'task-notes')).trackedSecs;
	expect(notes).toBe(4500);
});

test('the left edge of a block with a planned part moves the tracked start and keeps the plan', async ({
	page
}) => {
	// A tracked stretch 11:00-11:15 with the plan running on to 12:00.
	await openApp(page, '/today', { fixture: plannedFixture('11:00', '11:15', '12:00') });
	const strip = timelineStrip(page);
	await strip.getByRole('separator', { name: 'Start of Design notes, 11:00' }).focus();
	await page.keyboard.press('ArrowLeft');
	await expect(strip.getByRole('link', { name: /^Design notes · 10:59–11:15/ })).toBeVisible();
	await expect(strip.getByTestId('timeline-planned')).toHaveAccessibleName(/planned until 12:00/);
});

test('a planned part starting before now has a stronger fill up to now', async ({ page }) => {
	// Planned 11:05-12:00, the clock being at 11:30.
	await openApp(page, '/today', { fixture: plannedFixture('11:05', '11:05', '12:00') });
	const planned = timelineStrip(page).getByTestId('timeline-planned');
	await expect(planned.getByTestId('timeline-planned-past')).toHaveCount(1);
});

test('a fully planned segment in the future has no tracked end handle', async ({ page }) => {
	await openApp(page, '/today', { fixture: plannedFixture('12:00', '12:00', '13:00') });
	const strip = timelineStrip(page);
	await expect(strip.getByRole('separator', { name: /^End of Design notes, 12:00/ })).toHaveCount(
		0
	);
});

test('the end of a fully planned segment started in the past adds tracked time, no lock needed', async ({
	page
}) => {
	// Planned 11:05-12:00, the clock being at 11:30.
	await openApp(page, '/today', { fixture: plannedFixture('11:05', '11:05', '12:00') });
	const strip = timelineStrip(page);
	await strip.getByRole('separator', { name: 'End of Design notes, 11:05' }).focus();
	await page.keyboard.press('ArrowRight');
	await expect(strip.getByRole('link', { name: /^Design notes · 11:05–11:06/ })).toBeVisible();
	expect(await calls(page, 'set_stretch_range')).toHaveLength(1);
});

test("a past fully planned segment's tracked end handle does not cover the previous block's end handle", async ({
	page
}) => {
	// Buy groceries is tracked 10:30-11:00; Design notes planned 11:00-12:00 right after it, the clock at 11:30.
	await openApp(page, '/today', { fixture: plannedFixture('11:00', '11:00', '12:00') });
	const strip = timelineStrip(page);
	const prev = strip.getByRole('separator', { name: 'End of Buy groceries, 11:00' });
	const own = strip.getByRole('separator', { name: 'End of Design notes, 11:00' });
	const p = (await prev.boundingBox())!;
	const o = (await own.boundingBox())!;
	// The planned block's tracked end handle lies inside it, right of the previous block's end handle.
	expect(o.x).toBeGreaterThanOrEqual(p.x + p.width - 0.5);
	// The press at the previous handle's middle reaches that handle.
	const hit = await page.evaluate(
		([x, y]) =>
			document.elementFromPoint(x, y)?.closest('[role=separator]')?.getAttribute('aria-label'),
		[p.x + p.width / 2, p.y + p.height / 2]
	);
	expect(hit).toBe('End of Buy groceries, 11:00');
});

test('a one-tag block blends from a darker to a lighter version of its own colour, beside a two-tag blend', async ({
	page
}) => {
	const today = localDateKey();
	const fixture = seedFixture(today);
	const block = (id: string, tagIds: string[], from: string, to: string) =>
		trackedTask(fixture, today, { id, title: id, tagIds, spans: [[from, to]] });
	// Its own day: one tag, two tags, one tag, a break, no tag.
	fixture.tasks = [
		block('one-work', ['tag-work'], '07:00', '08:00'),
		block('two-tags', ['tag-work', 'tag-home'], '08:00', '09:00'),
		block('one-learn', ['tag-learn'], '09:00', '10:00'),
		block('a-break', [BREAK_TAG_ID], '10:00', '10:30'),
		block('no-tag', [], '10:30', '11:30')
	];
	await openApp(page, '/today', { fixture });
	const strip = timelineStrip(page);
	const image = (id: string) =>
		strip
			.locator(`[data-task-id="${id}"]`)
			.evaluate((el) => (el as HTMLElement).style.backgroundImage);
	const vars = (css: string) => css.match(/--color-nord\d+/g) ?? [];

	const one = await image('one-work');
	expect(one.match(/color-mix/g)).toHaveLength(2);
	expect(new Set(vars(one))).toEqual(new Set(['--color-nord10']));
	const two = await image('two-tags');
	expect(vars(two)).toEqual(['--color-nord10', '--color-nord14']);
	expect(two).not.toContain('color-mix');
	expect(await image('a-break')).toBe('');
	expect(await image('no-tag')).toBe('');

	// Both ends are painted: three different colours (the darker end, the tag's own, the lighter end).
	const ends = await page.evaluate(() => {
		const probe = document.createElement('div');
		document.body.append(probe);
		const read = (c: string) => (
			(probe.style.backgroundColor = c),
			getComputedStyle(probe).backgroundColor
		);
		const own = 'var(--color-nord10)';
		const out = [
			read(`color-mix(in oklab, ${own} calc(100% - var(--one-tag-dark)), black)`),
			read(own),
			read(`color-mix(in oklab, ${own} calc(100% - var(--one-tag-light)), white)`)
		];
		probe.remove();
		return out;
	});
	expect(ends.every((c) => c !== '' && c !== 'rgba(0, 0, 0, 0)')).toBe(true);
	expect(new Set(ends).size).toBe(3);

	await page.waitForTimeout(500);
	await shot(strip, 'timeline-one-tag-blend');
	await page.evaluate(() => (document.documentElement.dataset.scheme = 'catppuccin'));
	await page.waitForTimeout(500); // let the colour transitions finish
	await shot(strip, 'timeline-one-tag-blend-catppuccin');
	await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
	await page.waitForTimeout(500);
	await shot(strip, 'timeline-one-tag-blend-catppuccin-light');
});

test('dragging an end across a block into the running block of the same task still ends on release', async ({
	page
}) => {
	const today = localDateKey();
	const fixture = seedFixture(today);
	const task = (id: string, title: string, spans: [string, string][]) =>
		trackedTask(fixture, today, { id, title, tagIds: [], spans });
	// The same task before and after another one, and running again since 11:10 (the clock is at 11:30).
	const v = task('v', 'Questionnaire', [['10:50', '11:00']]);
	fixture.tasks = [v, task('p', 'Planning', [['11:00', '11:10']])];
	await openApp(page, '/today', { fixture });
	await emitTick(page, { taskId: 'v', plannedSecs: 3600, elapsedSecs: v.trackedSecs + 1200 });
	const strip = timelineStrip(page);
	const ppm = await pxPerMin(strip.getByRole('link', { name: 'Planning · 11:00–11:10 · 10m' }), 10);
	const handle = strip.getByRole('separator', { name: 'End of Questionnaire, 11:00' });
	await handle.hover();
	// Its end reaches the running block: the preview joins the two, which takes the dragged block (and the
	// handle holding the pointer) off the strip. The release must still end the drag and send it.
	const { x, y } = await dragHandleBy(page, handle, 15, ppm, { release: false, steps: 15 });
	await expect(handle).toHaveCount(0);
	await expect(page.getByTestId('timeline-drag-label')).toHaveText('11:15');
	await page.mouse.up();
	await expect(page.getByTestId('timeline-drag-label')).toHaveCount(0);
	expect(await calls(page, 'resize_stretch')).toHaveLength(1);
	// Hovering afterwards moves nothing: no drag is left behind.
	await page.mouse.move(x - 20 * ppm, y, { steps: 5 });
	await expect(page.getByTestId('timeline-drag-label')).toHaveCount(0);
	expect(await calls(page, 'resize_stretch')).toHaveLength(1);
});
