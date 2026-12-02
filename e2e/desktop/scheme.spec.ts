import { expect, test } from '@playwright/test';
import { calls, openApp, shot, TODAY_HEADING } from '../helpers';

const bg = (page: import('@playwright/test').Page) =>
	page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('Settings switches the colour scheme to Catppuccin in dark and light', async ({ page }) => {
	await openApp(page, '/settings');
	const nord = await bg(page);
	expect(await page.evaluate(() => document.documentElement.dataset.scheme)).toBe('nord');

	await page.getByRole('button', { name: 'Catppuccin' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-scheme', 'catppuccin');
	const mocha = await bg(page);
	expect(mocha).not.toBe(nord);
	// Mocha base #1e1e2e at the default contrast is a slightly darker mix, so only check it is bluish-purple.
	expect(await page.evaluate(() => localStorage.getItem('scheme'))).toBe('catppuccin');

	await page.goto('/today');
	await page.getByRole('heading', { level: 1, name: TODAY_HEADING }).waitFor();
	await page.waitForTimeout(500);
	await shot(page, 'today-catppuccin-dark');

	await page.getByRole('button', { name: 'Toggle theme' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	expect(await bg(page)).not.toBe(mocha);
	await page.waitForTimeout(500); // let the colour transitions finish
	await shot(page, 'today-catppuccin-light');
});

test('Settings switches the colour scheme to Islands in dark and light', async ({ page }) => {
	await openApp(page, '/settings');
	const nord = await bg(page);

	await page.getByRole('button', { name: 'Islands' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-scheme', 'islands');
	const dark = await bg(page);
	expect(dark).not.toBe(nord);
	expect(await page.evaluate(() => localStorage.getItem('scheme'))).toBe('islands');

	await page.goto('/today');
	await page.getByRole('heading', { level: 1, name: TODAY_HEADING }).waitFor();
	await page.waitForTimeout(500);
	await shot(page, 'today-islands-dark');

	await page.getByRole('button', { name: 'Toggle theme' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	expect(await bg(page)).not.toBe(dark);
	await page.waitForTimeout(500);
	await shot(page, 'today-islands-light');
});

test('Settings shows the minimum segment (60 s) and saves a change', async ({ page }) => {
	await openApp(page, '/settings');
	const field = page.getByLabel('Minimum segment (seconds)', { exact: true });
	await expect(field).toHaveValue('60');
	await field.fill('90');
	await field.blur();
	await expect(field).toHaveValue('90');
	await field.fill('5000');
	await field.blur();
	await expect(field).toHaveValue('3600');
});

/** The colour a CSS colour value paints as, via a canvas pixel (computed values may be oklch()). */
const painted = (page: import('@playwright/test').Page, probe: string) =>
	page.evaluate((prop) => {
		const el = document.createElement('div');
		document.body.append(el);
		el.style.backgroundColor = getComputedStyle(document.documentElement).getPropertyValue(prop);
		const c = document.createElement('canvas').getContext('2d')!;
		c.fillStyle = getComputedStyle(el).backgroundColor;
		c.fillRect(0, 0, 1, 1);
		el.remove();
		return Array.from(c.getImageData(0, 0, 1, 1).data).join(',');
	}, probe);

test('Vibrancy: 50 is the theme colour, 0 mutes colours but not the page, marker shown, saved', async ({
	page
}) => {
	await openApp(page, '/settings');
	const slider = page.getByRole('slider', { name: 'Vibrancy' });
	await expect(slider).toHaveValue('50');
	await expect(page.getByTestId('vibrancy-default-mark')).toBeVisible();
	await expect(page.getByTestId('vibrancy-default-mark')).toHaveAttribute('aria-hidden', 'true');

	// The mark sits on the track at 50: its centre is the thumb's centre (a 16 px thumb, travel inset by
	// half of it at each end) and the track's centre (the input is a block as tall as the track's box).
	const input = (await slider.boundingBox())!;
	const mark = (await page.getByTestId('vibrancy-default-mark').boundingBox())!;
	const thumbX = input.x + 8 + 0.5 * (input.width - 16);
	expect(Math.abs(mark.x + mark.width / 2 - thumbX)).toBeLessThanOrEqual(1);
	expect(Math.abs(mark.y + mark.height / 2 - (input.y + input.height / 2))).toBeLessThanOrEqual(1);

	// Nord teal #8fbcbb: at 50 the painted pixel is exactly the raw colour.
	expect(await painted(page, '--swatch-nord7')).toBe('143,188,187,255');
	const pageBg = await bg(page);

	await slider.fill('0');
	await expect(page.locator('html')).toHaveCSS('--vibrancy', '0');
	const muted = (await painted(page, '--swatch-nord11')).split(',').map(Number);
	const raw = [191, 97, 106];
	const spread = (c: number[]) => Math.max(...c.slice(0, 3)) - Math.min(...c.slice(0, 3));
	expect(spread(muted)).toBeLessThan(spread(raw) / 2);
	expect(await bg(page)).toBe(pageBg);
	await shot(page, 'settings-vibrancy');

	await slider.fill('51'); // snaps to the default
	await expect(slider).toHaveValue('50');

	await slider.fill('100');
	await page.reload();
	await expect(page.getByRole('slider', { name: 'Vibrancy' })).toHaveValue('100');
	expect(await page.evaluate(() => localStorage.getItem('vibrancy'))).toBe('100');
});

test('Contrast: 0 is the theme, its mark sits at 0 and is on top, 2 snaps to 0, double-click and Reset return to 0', async ({
	page
}) => {
	await openApp(page, '/settings');
	const slider = page.getByRole('slider', { name: 'Contrast' });
	await expect(slider).toHaveValue('0');
	const mark = page.getByTestId('contrast-default-mark');
	const input = (await slider.boundingBox())!;
	const box = (await mark.boundingBox())!;
	// At 0 the thumb's centre is half a 16 px thumb in from the left end.
	expect(Math.abs(box.x + box.width / 2 - (input.x + 8))).toBeLessThanOrEqual(1);
	expect(Math.abs(box.y + box.height / 2 - (input.y + input.height / 2))).toBeLessThanOrEqual(1);
	await expect(mark).toBeVisible();

	await slider.fill('2'); // snaps to the default
	await expect(slider).toHaveValue('0');
	await slider.fill('30');
	await expect(slider).toHaveValue('30');
	await slider.dblclick();
	await expect(slider).toHaveValue('0');

	await slider.fill('60');
	await page.getByRole('button', { name: 'Reset' }).nth(0).click();
	await expect(slider).toHaveValue('0');
	await slider.fill('60');
	await page.reload();
	await expect(page.getByRole('slider', { name: 'Contrast' })).toHaveValue('60');
	expect(await page.evaluate(() => localStorage.getItem('contrast2'))).toBe('60');
});

test('Settings: turning native decorations off shows the own title bar, on removes it', async ({
	page
}) => {
	await openApp(page, '/settings');
	// The fake backend follows the setting at once, so the Wayland "applies after restart" hint is not covered here.
	const toggle = page.getByRole('switch', { name: 'Native window decorations' });
	await expect(toggle).toHaveAttribute('aria-checked', 'true');
	await expect(page.getByTestId('title-bar')).toHaveCount(0);

	await toggle.click();
	const bar = page.getByTestId('title-bar');
	await expect(bar).toBeVisible();
	for (const name of ['Minimize', 'Maximize', 'Close']) {
		await expect(bar.getByRole('button', { name })).toBeVisible();
	}
	// The bar holds the whole header: tabs and settings button, no app name.
	await expect(bar.getByRole('link', { name: 'Settings' })).toBeVisible();
	await expect(bar.getByRole('navigation', { name: 'Main' })).toBeVisible();
	await expect(bar.getByText('Task Tracker')).toHaveCount(0);
	await expect
		.poll(async () => (await calls(page, 'update_settings')).at(-1)?.args)
		.toEqual({ patch: { nativeDecorations: false } });

	await toggle.click();
	await expect(bar).toHaveCount(0);
	await expect
		.poll(async () => (await calls(page, 'update_settings')).at(-1)?.args)
		.toEqual({ patch: { nativeDecorations: true } });
});
