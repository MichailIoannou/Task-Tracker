import { expect, test } from '@playwright/test';
import { openApp } from '../helpers';

const saveFailed = (page: import('@playwright/test').Page, reason: string) =>
	page.evaluate((r) => window.__fake.emit('save-failed', r), reason);

test('a save error shows top right under the header and stays until dismissed with its X', async ({
	page
}) => {
	await page.setViewportSize({ width: 1400, height: 900 });
	await openApp(page, '/today');
	await saveFailed(page, 'There is not enough space on the disk.');

	const toast = page.getByTestId('toast');
	await expect(toast).toHaveCount(1);
	await expect(toast).toHaveAttribute('data-variant', 'error');
	await expect(toast).toContainText('Your change could not be saved');
	await expect(toast).toContainText('There is not enough space on the disk.');

	// Top right: just under the 56 px header, the page gutter in from the right edge.
	const box = (await toast.boundingBox())!;
	expect(box.y).toBeGreaterThanOrEqual(56);
	expect(box.y).toBeLessThan(90);
	expect(1400 - (box.x + box.width)).toBeCloseTo(24, -1);

	// The X is hidden until the toast is hovered.
	const close = toast.getByRole('button', { name: 'Dismiss' });
	await page.mouse.move(10, 10);
	await expect(close).toHaveCSS('opacity', '0');
	// Errors do not time out (an info toast would be gone after 4 s).
	await page.waitForTimeout(4500);
	await expect(toast).toHaveCount(1);
	await toast.hover();
	await expect(close).toHaveCSS('opacity', '1');
	await close.click();
	await expect(toast).toHaveCount(0);
});

test('the same error shows once, and at most three toasts are visible, newest on top', async ({
	page
}) => {
	await openApp(page, '/today');
	await saveFailed(page, 'Reason A');
	await saveFailed(page, 'Reason A');
	await expect(page.getByTestId('toast')).toHaveCount(1);

	for (const r of ['Reason B', 'Reason C', 'Reason D']) await saveFailed(page, r);
	const visible = page.locator('[data-sonner-toast][data-visible="true"]');
	await expect(visible).toHaveCount(3);
	await expect(page.locator('[data-sonner-toast][data-front="true"]')).toContainText('Reason D');
});
