import { expect, test } from '@playwright/test';
import { calls, openApp } from '../helpers';

test('Settings still opens and shows its controls when one settings command fails', async ({
	page
}) => {
	await openApp(page, '/today');
	// Only the window-decorations read fails, as on a backend that does not have the command.
	await page.evaluate(() => {
		const internals = (window as any).__TAURI_INTERNALS__;
		const invoke = internals.invoke;
		internals.invoke = (cmd: string, args: unknown) =>
			cmd === 'get_native_decorations'
				? Promise.reject('Command get_native_decorations not found')
				: invoke(cmd, args);
	});

	await page.getByRole('link', { name: 'Settings', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Catppuccin' })).toBeVisible();
	await expect(page.getByLabel('Minimum segment (seconds)', { exact: true })).toHaveValue('60');

	// The failure is logged to the backend rather than swallowed.
	const logged = (await calls(page, 'log_message')).map((c) => String(c.args.message));
	expect(logged.some((m) => m.includes('Could not read the window decorations setting'))).toBe(
		true
	);
});
