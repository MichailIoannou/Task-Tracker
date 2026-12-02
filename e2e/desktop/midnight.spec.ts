import { expect, test } from '@playwright/test';
import { calls, openApp } from '../helpers';

// The `today` store watches for midnight while something shows it; the day store re-reads the
// day tracker when the date changes (the backend only returns one dated today).
test('midnight: the day tracker is read again once the date changes', async ({ page }) => {
	await openApp(page, '/today', { today: '2026-10-21' });
	expect(await calls(page, 'get_day')).toHaveLength(1);

	await page.clock.fastForward('06:00:00');
	expect(await calls(page, 'get_day')).toHaveLength(1);
	// 11:30 + 13 h: past midnight, and past the store's one-second slack.
	await page.clock.fastForward('07:00:00');
	await expect.poll(async () => (await calls(page, 'get_day')).length).toBe(2);
});
