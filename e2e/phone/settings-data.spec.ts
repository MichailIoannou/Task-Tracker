import { expect, test, type Page } from '@playwright/test';
import { calls, openApp, pageErrors } from '../helpers';

const TODAY = '2026-10-07';
const SAVE_URI =
	'content://com.android.externalstorage.documents/document/primary%3ADownload%2Fbackup.json';
const OPEN_URI =
	'content://com.android.providers.downloads.documents/document/primary%3ADownload%2Fold.json';

const picker = (page: Page, which: 'open' | 'save', value: string | null) =>
	page.evaluate(([w, v]) => void (window.__fake.dialog[w as 'open' | 'save'] = v), [which, value]);
const dataCalls = (page: Page) =>
	calls(page).then((c) => c.filter((x) => /export|import/.test(x.cmd)));

test('export: the save picker, then the export command with its address', async ({ page }) => {
	await openApp(page, '/settings', { today: TODAY });
	await picker(page, 'save', SAVE_URI);
	await page.getByRole('button', { name: 'Export data…' }).click();
	await expect(page.getByText('Exported to backup.json')).toBeVisible();
	expect(await dataCalls(page)).toEqual([{ cmd: 'export_to_uri', args: { uri: SAVE_URI } }]);
	expect(pageErrors(page)).toEqual([]);
});

test('import: pick, confirm, then the import command with the address', async ({ page }) => {
	await openApp(page, '/settings', { today: TODAY });
	await picker(page, 'open', OPEN_URI);
	await page.getByRole('button', { name: 'Import data…' }).click();
	await expect(page.getByRole('dialog')).toContainText('contents of old.json');
	expect(await dataCalls(page)).toEqual([]);
	await page.getByRole('button', { name: 'Import', exact: true }).click();
	await expect(page.getByText('Imported old.json')).toBeVisible();
	expect(await dataCalls(page)).toEqual([{ cmd: 'import_from_uri', args: { uri: OPEN_URI } }]);
});

test('cancelling either picker does nothing', async ({ page }) => {
	await openApp(page, '/settings', { today: TODAY });
	await page.getByRole('button', { name: 'Export data…' }).click();
	await page.getByRole('button', { name: 'Import data…' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.getByText(/Exported|Imported/)).toHaveCount(0);
	expect(await dataCalls(page)).toEqual([]);
});

test('the phone has no native-decorations setting and no title bar', async ({ page }) => {
	await openApp(page, '/settings', { today: TODAY });
	await expect(page.getByRole('switch', { name: 'Native window decorations' })).toHaveCount(0);
	await expect(page.getByText('Native window decorations')).toHaveCount(0);
	await expect(page.getByTestId('title-bar')).toHaveCount(0);
	expect((await calls(page, 'get_native_decorations')).length).toBe(0);
});
