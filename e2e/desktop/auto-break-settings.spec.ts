import { expect, test } from '@playwright/test';
import { calls, openApp } from '../helpers';
import type { Page } from '@playwright/test';

/** The automatic-break group of the last `update_settings` call that changed it. */
const lastAutoBreak = async (page: Page) =>
	(await calls(page, 'update_settings')).filter((c) => (c.args.patch as any).autoBreak).at(-1)?.args
		.patch;

test('Settings → Tracking shows the automatic breaks, on with 10 minutes, and saves changes', async ({
	page
}) => {
	await openApp(page, '/settings');
	const lock = page.getByRole('switch', { name: 'Break while the screen is locked' });
	const idle = page.getByRole('switch', { name: 'Break when idle' });
	await expect(lock).toHaveAttribute('aria-checked', 'true');
	await expect(idle).toHaveAttribute('aria-checked', 'true');
	await expect(page.getByLabel('Idle time (minutes)', { exact: true })).toHaveValue('10');

	await lock.click();
	await expect(lock).toHaveAttribute('aria-checked', 'false');
	await expect
		.poll(() => lastAutoBreak(page))
		.toEqual({ autoBreak: { onLock: false, onIdle: true, idleMins: 10 } });

	const mins = page.getByLabel('Idle time (minutes)', { exact: true });
	await mins.fill('15');
	await mins.press('Enter');
	await expect
		.poll(() => lastAutoBreak(page))
		.toEqual({ autoBreak: { onLock: false, onIdle: true, idleMins: 15 } });
});
