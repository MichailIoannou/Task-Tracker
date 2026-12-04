import { expect, test, type Page } from '@playwright/test';
import { BREAK_TAG_ID, seedFixture } from '../fake-backend';
import {
	calls,
	clockOf,
	column,
	fakeTask,
	fakeTimer,
	localDateKey,
	addStretch,
	openApp,
	shot,
	timelineStrip
} from '../helpers';

// Seeded stretches of today (the clock reads 11:30): 08:00-08:15, Design notes 08:15-09:00, Break
// 09:00-09:15, Design notes 09:15-09:45, 09:45-10:30, 10:30-11:00. The fake place_task_at never starts the timer.

/** Drags the card of the Todo task `title` onto the strip at clock time `hh:mm` of today. */
async function dropAt(
	page: Page,
	title: string,
	hh: number,
	mm: number,
	fixture?: ReturnType<typeof seedFixture>
) {
	await openApp(page, '/today', fixture ? { fixture } : undefined);
	const strip = timelineStrip(page);
	const ref = (await strip
		.getByRole('link', { name: /^Design notes · 08:15–09:00/ })
		.boundingBox())!;
	const box = (await strip.boundingBox())!;
	const ppm = ref.width / 45;
	const x = ref.x - box.x + (hh * 60 + mm - (8 * 60 + 15)) * ppm;
	const card = column(page, 'Todo').locator('[data-task-id]', { hasText: title });
	const id = (await card.getAttribute('data-task-id'))!;
	await card.dragTo(strip, { targetPosition: { x, y: box.height / 2 } });
	return { id, strip };
}

const stretchesOf = async (page: Page, id: string) => (await fakeTask(page, id)).stretches;
/** The seeded planned duration (hours) of the task `title`. */
const planOf = (title: string) =>
	seedFixture(localDateKey()).tasks.find((t) => t.title === title)!.duration;

test('dropping a task card on a gap adds a block from the drop time', async ({ page }) => {
	const { id, strip } = await dropAt(page, 'Write the weekly report', 11, 10);
	const placed = await calls(page, 'place_task_at');
	expect(placed).toHaveLength(1);
	expect(placed[0].args.taskId).toBe(id);
	const s = await stretchesOf(page, id);
	expect(s).toHaveLength(1);
	expect(clockOf(s[0].start)).toBe('11:10');
	await expect(
		strip.getByRole('link', { name: /^Write the weekly report · 11:10–/ })
	).toBeVisible();
	// Stopped by now (11:30): the plan stays, its rest is planned time off the timeline.
	expect((await fakeTask(page, id)).duration).toBe(planOf('Write the weekly report'));
});

test('dropping a task card on a break takes the break', async ({ page }) => {
	const { id, strip } = await dropAt(page, 'Review pull requests', 9, 5);
	const placed = await calls(page, 'place_task_at');
	expect(placed).toHaveLength(1);
	const s = await stretchesOf(page, id);
	expect(s.map((x) => [clockOf(x.start), clockOf(x.end)])).toEqual([['09:00', '09:15']]);
	await expect(
		strip.getByRole('link', { name: /^Review pull requests · 09:00–09:15/ })
	).toBeVisible();
	await expect(strip.getByRole('link', { name: /^Break · 09:00–09:15/ })).toHaveCount(0);
});

test('a drop at the end, before now, places a short block', async ({ page }) => {
	const { id } = await dropAt(page, 'Write the weekly report', 11, 25);
	const placed = await calls(page, 'place_task_at');
	expect(placed).toHaveLength(1);
	const s = await stretchesOf(page, id);
	expect(s).toHaveLength(1);
	expect(clockOf(s[0].start)).toBe('11:25');
});

test('a drop onto a block of another task is refused', async ({ page }) => {
	const { id, strip } = await dropAt(page, 'Write the weekly report', 10, 45);
	expect(await stretchesOf(page, id)).toHaveLength(0);
	await expect(strip.getByRole('link', { name: /^Write the weekly report · / })).toHaveCount(0);
});

test('a cancelled drag (dragend with no drop) clears the preview', async ({ page }) => {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	const box = (await strip.boundingBox())!;
	const card = column(page, 'Todo').locator('[data-task-id]', {
		hasText: 'Write the weekly report'
	});
	// Synthetic events: a real drag cannot be paused over the strip and then cancelled.
	await page.evaluate(
		({ x, y }) => {
			const dt = new DataTransfer();
			const card = document.querySelector('[data-task-id="task-1"]')!;
			const strip = document.querySelector('[aria-label^="Timeline"]')!;
			const fire = (el: Element, type: string, cx = 0, cy = 0) =>
				el.dispatchEvent(
					new DragEvent(type, {
						dataTransfer: dt,
						bubbles: true,
						cancelable: true,
						clientX: cx,
						clientY: cy
					})
				);
			fire(card, 'dragstart');
			fire(strip, 'dragover', x, y);
		},
		{ x: box.x + box.width - 30, y: box.y + 10 }
	);
	await expect(page.getByTestId('timeline-place-preview')).toBeVisible();
	await card.dispatchEvent('dragend');
	await expect(page.getByTestId('timeline-place-preview')).toHaveCount(0);
});

test('dropping a task card on the timeline of an empty day places it', async ({ page }) => {
	// Today with no stretches at all: the strip has no blocks, so it has no drawn origin.
	const seed = seedFixture(localDateKey());
	const fixture = {
		...seed,
		tasks: seed.tasks.filter((t) => t.stretches.length === 0 && !t.tagIds.includes(BREAK_TAG_ID)),
		day: null
	};
	await openApp(page, '/today', { fixture });
	const strip = timelineStrip(page);
	const box = (await strip.boundingBox())!;
	const card = column(page, 'Todo').locator('[data-task-id]', {
		hasText: 'Write the weekly report'
	});
	const id = (await card.getAttribute('data-task-id'))!;
	// The strip spans 2.5 hours up to now (11:30): the middle of it is 10:15.
	await card.dragTo(strip, { targetPosition: { x: box.width / 2, y: box.height / 2 } });
	const placed = await calls(page, 'place_task_at');
	expect(placed).toHaveLength(1);
	expect(placed[0].args.taskId).toBe(id);
	const s = await stretchesOf(page, id);
	expect(s).toHaveLength(1);
	expect(clockOf(s[0].start)).toBe('10:15');
	await expect(
		strip.getByRole('link', { name: /^Write the weekly report · 10:15–/ })
	).toBeVisible();
});

test('dropping a task card after now plans time instead of tracking it', async ({ page }) => {
	// The strip reaches 14:00 because Design notes has a planned segment 13:00-14:00 after now (11:30).
	const today = localDateKey();
	const fixture = seedFixture(today);
	addStretch(fixture, today, 'task-notes', '13:00', '13:00', '14:00');
	const { id, strip } = await dropAt(page, 'Write the weekly report', 12, 0, fixture);
	const added = await calls(page, 'place_task_at');
	expect(added).toHaveLength(1);
	expect(added[0].args.taskId).toBe(id);
	const s = await stretchesOf(page, id);
	expect(s).toHaveLength(1);
	expect(clockOf(s[0].start)).toBe('12:00');
	// Nothing tracked: a fully planned segment of the remaining hour, outlined, stopped by the 13:00 one.
	expect(s[0].start).toBe(s[0].end);
	expect(clockOf(s[0].planEnd!)).toBe('13:00');
	await expect(strip.getByTestId('timeline-planned')).toHaveCount(2);
	// A planned segment is not the plan: the task's planned time is unchanged.
	expect((await fakeTask(page, id)).duration).toBe(planOf('Write the weekly report'));
	await shot(page, 'place-task-future-planned');
});

test('a drop on a planned part is refused', async ({ page }) => {
	const today = localDateKey();
	const fixture = seedFixture(today);
	addStretch(fixture, today, 'task-notes', '13:00', '13:00', '14:00');
	const { id } = await dropAt(page, 'Write the weekly report', 13, 30, fixture);
	expect(await calls(page, 'place_task_at')).toHaveLength(0);
	expect(await stretchesOf(page, id)).toHaveLength(0);
});

/** Drags the break box onto the strip at clock time `hh:mm` of today. */
async function dropBreakAt(page: Page, hh: number, mm: number) {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	const ref = (await strip
		.getByRole('link', { name: /^Design notes · 08:15–09:00/ })
		.boundingBox())!;
	const box = (await strip.boundingBox())!;
	const x = ref.x - box.x + (hh * 60 + mm - (8 * 60 + 15)) * (ref.width / 45);
	await page.getByTestId('break-box').dragTo(strip, { targetPosition: { x, y: box.height / 2 } });
	return strip;
}

test('dropping the break box on a gap adds a break of a quarter hour', async ({ page }) => {
	const strip = await dropBreakAt(page, 11, 5);
	expect(await calls(page, 'add_break_at')).toHaveLength(1);
	await expect(strip.getByRole('link', { name: /^Break · 11:05–11:20/ })).toBeVisible();
	// The drag is no click: no break was started.
	expect(await calls(page, 'pause_timer')).toHaveLength(0);
	await expect(page.getByTestId('break-box')).not.toHaveAttribute('data-drag-source');
});

test('a break dropped near now stops there, and one dropped on a block is refused', async ({
	page
}) => {
	const strip = await dropBreakAt(page, 11, 22);
	await expect(strip.getByRole('link', { name: /^Break · 11:22–11:30/ })).toBeVisible();
	const taken = await dropBreakAt(page, 10, 0);
	expect(await calls(page, 'add_break_at')).toHaveLength(0);
	await expect(taken.getByRole('link', { name: /^Break · 10:00/ })).toHaveCount(0);
});

test('the running task dropped just before its running block joins it', async ({ page }) => {
	await openApp(page, '/today');
	const strip = timelineStrip(page);
	const card = page.locator('[data-task-id]', { hasText: 'Write the weekly report' }).first();
	const id = (await card.getAttribute('data-task-id'))!;
	// Started 5 minutes ago (the clock reads 11:30): running 11:25-11:30.
	await page.evaluate(
		(taskId) =>
			(window as any).__TAURI_INTERNALS__.invoke('start_timer', { taskId, elapsedSecs: 300 }),
		id
	);
	await expect(
		strip.getByRole('link', { name: /^Write the weekly report · 11:25–11:30/ })
	).toBeVisible();
	const ref = (await strip
		.getByRole('link', { name: /^Design notes · 08:15–09:00/ })
		.boundingBox())!;
	const box = (await strip.boundingBox())!;
	const x = ref.x - box.x + (11 * 60 + 10 - (8 * 60 + 15)) * (ref.width / 45);
	await card.dragTo(strip, { targetPosition: { x, y: box.height / 2 } });
	// Placed (not refused as already running): the stretch fills the gap up to the running block.
	expect(await calls(page, 'place_task_at')).toHaveLength(1);
	// One block up to now (the fake moves the open block's start; Rust saves 11:10-11:25 and joins it).
	expect(Math.round((await fakeTimer(page))!.elapsedSecs / 60)).toBe(20);
	await expect(
		strip.getByRole('link', { name: /^Write the weekly report · 11:10–11:30/ })
	).toBeVisible();
});
