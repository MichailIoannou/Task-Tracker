import { expect, test } from '@playwright/test';
import { calls, openApp, shot } from '../helpers';

const TODAY = '2026-10-14';

test('settings: the minimum segment is the app own stepper, not a native number input', async ({
	page
}) => {
	await openApp(page, '/settings', { today: TODAY });
	const field = page.getByLabel('Minimum segment (seconds)', { exact: true });
	await expect(field).toHaveAttribute('type', 'text');
	await expect(page.locator('input[type="number"], input[type="date"]')).toHaveCount(0);

	// Settings has more than one stepper (idle time too): use the named ones.
	const increase = page.getByRole('button', { name: 'Increase Minimum segment (seconds)' });
	const decrease = page.getByRole('button', { name: 'Decrease Minimum segment (seconds)' });
	await increase.click();
	await expect(field).toHaveValue('61');
	await decrease.click();
	await decrease.click();
	await expect(field).toHaveValue('59');
	const saved = async () =>
		(await calls(page, 'update_settings')).filter(
			(c) => 'minSegmentSecs' in (c.args.patch as object)
		);
	await expect.poll(async () => (await saved()).length).toBe(3);
	expect((await saved()).at(-1)!.args).toEqual({ patch: { minSegmentSecs: 59 } });

	await field.focus();
	await page.keyboard.press('ArrowUp');
	await expect(field).toHaveValue('60');
});

test('task page: a date picked in the popover changes the task date', async ({ page }) => {
	await openApp(page, '/task/task-notes', { today: TODAY });
	await page.getByRole('button', { name: 'Date', exact: true }).click();
	await page.locator('[data-day="2026-10-23"]').click();
	await expect(page.locator('[data-slot="popover-content"]')).toHaveCount(0);
	const updates = await calls(page, 'update_task');
	expect((updates.at(-1)!.args.task as { date: string }).date).toBe('2026-10-23');
	await expect(page.getByRole('button', { name: 'Date', exact: true })).toContainText(
		/23 Oct|Oct 23/
	);
});

test('date popover: keyboard opens, arrows move, Enter selects, Escape closes', async ({
	page
}) => {
	await openApp(page, '/task/task-notes', { today: TODAY });
	const trigger = page.getByRole('button', { name: 'Date', exact: true });
	await trigger.focus();
	await page.keyboard.press('Enter');
	const focusedDay = () => page.evaluate(() => document.activeElement?.getAttribute('data-day'));
	const start = await focusedDay();
	expect(start).toMatch(/^\d{4}-\d{2}-\d{2}$/);

	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowDown');
	const expected = await page.evaluate((s) => {
		const [y, m, d] = s!.split('-').map(Number);
		const next = new Date(y, m - 1, d + 8);
		const pad = (n: number) => String(n).padStart(2, '0');
		return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
	}, start);
	expect(await focusedDay()).toBe(expected);
	await page.keyboard.press('PageDown');
	expect((await focusedDay())!.slice(0, 7)).not.toBe(expected.slice(0, 7));
	await page.keyboard.press('PageUp');
	expect(await focusedDay()).toBe(expected);

	await page.keyboard.press('Enter');
	await expect(page.locator('[data-slot="popover-content"]')).toHaveCount(0);
	const updates = await calls(page, 'update_task');
	expect((updates.at(-1)!.args.task as { date: string }).date).toBe(expected);

	await page.keyboard.press('Enter');
	await page.keyboard.press('Escape');
	await expect(page.locator('[data-slot="popover-content"]')).toHaveCount(0);
	await expect(trigger).toBeFocused();
});

test('quick add: a date picked from the popover is saved with the task', async ({ page }) => {
	await openApp(page, '/today', { today: TODAY });
	const col = page.getByRole('region', { name: 'In Progress', exact: true });
	await col.getByRole('button', { name: 'New Task' }).click();
	await col.getByRole('textbox', { name: 'Title' }).fill('Dated task');
	await col.getByRole('button', { name: 'Date', exact: true }).click();
	await page.locator('[data-day="2026-10-20"]').click();
	await col.getByRole('textbox', { name: 'Title' }).press('Enter');
	await expect.poll(async () => (await calls(page, 'create_task')).length).toBe(1);
	const created = await calls(page, 'create_task');
	expect(created).toHaveLength(1);
	expect((created[0].args.task as { date: string }).date).toBe('2026-10-20');
});

test('date picker screenshot', async ({ page }) => {
	await openApp(page, '/task/task-notes', { today: TODAY });
	await page.getByRole('button', { name: 'Date', exact: true }).click();
	await page.waitForTimeout(300);
	await shot(page, 'date-picker');
});
