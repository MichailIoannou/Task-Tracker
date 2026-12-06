// In-app updates and What's new, driven by the simulated update source (Settings › Developer) through
// `window.__updateSimulation` (dev builds), and the What's new start-up rule through the stored settings.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { SimulatedOutcome, SimulatedSource } from '../../src/lib/updates/simulatedSource';
import { calls, openApp, pageErrors } from '../helpers';

// Read from the source: constants.ts itself imports Svelte icon components, which Node cannot load.
const APP_VERSION = readFileSync('src/lib/constants.ts', 'utf8').match(
	/APP_VERSION = '([^']+)'/
)![1];

declare global {
	interface Window {
		__updateSimulation: SimulatedSource;
	}
}

/** Developer mode with the simulated update source set to `outcome`, before the app starts. */
async function simulate(page: Page, outcome: SimulatedOutcome) {
	await page.addInitScript((o) => {
		localStorage.setItem('developerMode', 'true');
		localStorage.setItem('updateSimulation', o);
	}, outcome);
}

const setPaused = (page: Page, paused: boolean) =>
	page.evaluate((p) => (window.__updateSimulation.paused = p), paused);

const settingsPatches = async (page: Page) =>
	(await calls(page, 'update_settings')).map((c) => c.args.patch as Record<string, unknown>);

const whatsNew = (page: Page) => page.getByRole('dialog', { name: 'What’s new' });

test.describe('update flow (simulated)', () => {
	test('check → toast and dot → dialog → download → ready → restart', async ({ page }) => {
		// The whole flow in one test: give it room on a busy machine.
		test.setTimeout(60_000);
		await simulate(page, 'available');
		await openApp(page, '/today');

		// The start-up check finds 1.01b: a toast and a dot on the header button.
		await expect(page.getByText('Task Tracker 1.01b is available')).toBeVisible();
		const dot = page.getByRole('button', { name: 'Update 1.01b available' });
		await expect(dot).toBeVisible();

		await dot.click();
		const dialog = page.getByRole('dialog', { name: 'Update available' });
		await expect(dialog).toBeVisible();
		await expect(dialog).toContainText(`Task Tracker 1.01b · you have ${APP_VERSION}`);
		await expect(dialog).toContainText('A Tasks page: one task across all the days it was used');

		await setPaused(page, true);
		await dialog.getByRole('button', { name: 'Download and install' }).click();
		const downloading = page.getByRole('dialog', { name: 'Downloading 1.01b…' });
		await expect(downloading.getByRole('progressbar', { name: 'Download' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Downloading 1.01b' })).toBeVisible();
		// The offer's toast is gone once the download starts.
		await expect(page.getByText('Task Tracker 1.01b is available')).toHaveCount(0);

		// Hide keeps it going in the background.
		await downloading.getByRole('button', { name: 'Hide' }).click();
		await expect(downloading).toBeHidden();
		await setPaused(page, false);

		await expect(page.getByText('1.01b is ready to install')).toBeVisible();
		const pill = page.getByRole('button', { name: 'Restart to update' });
		await expect(pill).toBeVisible();

		await pill.click();
		await expect.poll(() => page.evaluate(() => window.__updateSimulation.relaunches)).toBe(1);
		await expect(pill).toHaveCount(0);
		await expect(page.getByText('Restart simulated')).toBeVisible();
		expect(pageErrors(page)).toEqual([]);
	});

	test('Cancel download goes back to the offer', async ({ page }) => {
		await simulate(page, 'available');
		await openApp(page, '/today');
		await page.getByRole('button', { name: 'Update 1.01b available' }).click();
		await setPaused(page, true);
		await page.getByRole('button', { name: 'Download and install' }).click();
		await page.getByRole('button', { name: 'Cancel download' }).click();
		await expect(page.getByRole('dialog', { name: 'Update available' })).toBeVisible();
	});

	test('Skip this version hides it, and a later start does not announce it', async ({ page }) => {
		await simulate(page, 'available');
		await openApp(page, '/today');
		await page.getByRole('button', { name: 'Update 1.01b available' }).click();
		await page.getByRole('button', { name: 'Skip this version' }).click();
		await expect(page.getByRole('button', { name: 'Update 1.01b available' })).toHaveCount(0);
		await expect.poll(() => settingsPatches(page)).toContainEqual({ skippedVersion: '1.01b' });
	});

	test('a skipped version stays quiet at start', async ({ page }) => {
		await simulate(page, 'available');
		await openApp(page, '/today', { settings: { skippedVersion: '1.01b' } });
		await page.waitForTimeout(1000);
		await expect(page.getByRole('button', { name: 'Update 1.01b available' })).toHaveCount(0);
		await expect(page.getByText('Task Tracker 1.01b is available')).toHaveCount(0);
	});

	test('a stopped download: a toast with Try again, and the dot stays', async ({ page }) => {
		await simulate(page, 'download-failed');
		await openApp(page, '/today');
		await page.getByRole('button', { name: 'Update 1.01b available' }).click();
		await page.getByRole('button', { name: 'Download and install' }).click();
		await page.getByRole('button', { name: 'Hide' }).click();
		await expect(page.getByText('The 1.01b download stopped')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Update 1.01b available' })).toBeVisible();
	});

	test('a failed signature check stays a dialog with the explanation', async ({ page }) => {
		await simulate(page, 'signature-failed');
		await openApp(page, '/today');
		await page.getByRole('button', { name: 'Update 1.01b available' }).click();
		await page.getByRole('button', { name: 'Download and install' }).click();
		const dialog = page.getByRole('dialog', { name: 'The update could not be verified' });
		await expect(dialog).toBeVisible();
		await expect(dialog).toContainText(`${APP_VERSION} is unchanged`);
		// The footer's Close (the corner X is named Close too).
		await dialog.getByRole('button', { name: 'Close' }).first().click();
		await expect(dialog).toBeHidden();
	});

	test('View opens What’s new for the update; it downloads from there with the water title', async ({
		page
	}) => {
		await simulate(page, 'available');
		await openApp(page, '/today');
		await page.getByRole('button', { name: 'View' }).click();
		const panel = whatsNew(page);
		await expect(panel.getByRole('heading', { level: 1 })).toHaveText('What’s new in 1.01b');
		await expect(panel.getByTestId('release-meta')).toContainText('available');
		// No media is bundled for the sample: its clips say so.
		await expect(panel.getByText('Clip not downloaded').first()).toBeVisible();

		await setPaused(page, true);
		await panel.getByRole('button', { name: 'Download and install' }).click();
		await expect(panel.getByTestId('release-meta')).toContainText(/downloading \d+%/);
		const releases = panel.getByRole('complementary', { name: 'All releases' });
		await expect(releases.getByRole('listitem').first()).toContainText(/Updating… \d+%/);
		const title = panel.getByRole('heading', { level: 1 });
		await expect(title).toHaveAttribute('data-fill', /\d+/);
		await setPaused(page, false);

		await expect(panel.getByTestId('release-meta')).toContainText('ready to restart');
		await expect(title).toHaveAttribute('data-fill', '100');
		await expect(releases.getByRole('listitem').first()).toContainText('Downloaded');
		await expect(panel.getByRole('button', { name: 'Restart to update' })).toBeVisible();
	});
});

test.describe('What’s new at start-up', () => {
	test('opens once on the first start of a new version and tags where the update came from', async ({
		page
	}) => {
		await openApp(page, '/today', { settings: { lastSeenVersion: '1.05a' } });
		const panel = whatsNew(page);
		await expect(panel).toBeVisible();
		await expect(panel.getByRole('heading', { level: 1 })).toHaveText(
			`What’s new in ${APP_VERSION}`
		);
		await expect(panel.getByTestId('release-meta')).toContainText('installed');
		// The alpha builds' notes are not bundled, so only the installed release is listed.
		const releases = panel.getByRole('complementary', { name: 'All releases' });
		await expect(
			releases.getByRole('button', { name: new RegExp(`^${APP_VERSION}`) })
		).toContainText('Installed');
		await expect
			.poll(() => settingsPatches(page))
			.toContainEqual({ lastSeenVersion: APP_VERSION, updatedFrom: '1.05a' });

		// Its media is the copy for the app's theme (dark by default).
		await expect(panel.locator('video')).toHaveAttribute('src', '/whats-new/tracking-dark.webm');
		// The overlay covers the header; the theme button is pressed directly.
		await page.getByRole('button', { name: 'Toggle theme' }).dispatchEvent('click');
		await expect(panel.locator('video')).toHaveAttribute('src', '/whats-new/tracking-light.webm');
		await expect(panel.getByRole('img', { name: 'The weekly view' })).toHaveAttribute(
			'src',
			'/whats-new/weekly-light.jpg'
		);

		await page.keyboard.press('Escape');
		await expect(panel).toBeHidden();
	});

	test('Back closes it', async ({ page }) => {
		await openApp(page, '/today', { settings: { lastSeenVersion: '1.05a' } });
		await whatsNew(page).getByRole('button', { name: 'Back' }).click();
		await expect(whatsNew(page)).toBeHidden();
	});

	test('not on a fresh install: the version is only remembered', async ({ page }) => {
		await openApp(page, '/today');
		await expect.poll(() => settingsPatches(page)).toContainEqual({ lastSeenVersion: APP_VERSION });
		await expect(whatsNew(page)).toHaveCount(0);
	});

	test('not when the version is unchanged', async ({ page }) => {
		await openApp(page, '/today', { settings: { lastSeenVersion: APP_VERSION } });
		await page.waitForTimeout(300);
		await expect(whatsNew(page)).toHaveCount(0);
		expect(await settingsPatches(page)).toEqual([]);
	});

	test('not when the setting is off', async ({ page }) => {
		await openApp(page, '/today', {
			settings: { lastSeenVersion: '1.05a', whatsNewAfterUpdate: false }
		});
		await expect
			.poll(() => settingsPatches(page))
			.toContainEqual({
				lastSeenVersion: APP_VERSION,
				updatedFrom: '1.05a'
			});
		await expect(whatsNew(page)).toHaveCount(0);
	});

	test('the header version opens it', async ({ page }) => {
		await openApp(page, '/today');
		await page.getByTestId('app-version').click();
		await expect(whatsNew(page)).toBeVisible();
	});
});

test.describe('Settings › Updates', () => {
	const card = (page: Page) => page.locator('#updates-card');
	const status = (page: Page) => page.getByTestId('update-status');

	test('idle after the quiet start-up check, then up to date on a manual check', async ({
		page
	}) => {
		await openApp(page, '/settings');
		await expect(status(page)).toContainText(/Last checked today at 11:30/);
		await card(page).getByRole('button', { name: 'Check for updates' }).click();
		await expect(status(page)).toContainText('You’re up to date.');
	});

	test('checking, then offline with a toast and Try again', async ({ page }) => {
		await simulate(page, 'offline');
		await openApp(page, '/settings', { settings: { autoCheckUpdates: false } });
		await expect(status(page)).toContainText('Not checked yet');
		await card(page).getByRole('button', { name: 'Check for updates' }).click();
		await expect(status(page)).toContainText('Checking for updates…');
		await expect(status(page)).toContainText('Couldn’t reach GitHub');
		await expect(page.getByText('Can’t check for updates')).toBeVisible();
		await expect(card(page).getByRole('button', { name: 'Try again' })).toBeVisible();
	});

	test('available, downloading, ready', async ({ page }) => {
		await simulate(page, 'available');
		await openApp(page, '/settings', { settings: { autoCheckUpdates: false } });
		await card(page).getByRole('button', { name: 'Check for updates' }).click();
		await expect(status(page)).toContainText('1.01b is available · 7.4 MB');
		await card(page).getByRole('button', { name: 'View update' }).click();
		await setPaused(page, true);
		await page.getByRole('button', { name: 'Download and install' }).click();
		await page.getByRole('button', { name: 'Hide' }).click();
		await expect(status(page)).toContainText(/Downloading 1\.01b · \d+%/);
		await setPaused(page, false);
		await expect(status(page)).toContainText('1.01b is downloaded. Restart to finish.');
		await expect(card(page).getByRole('button', { name: 'Restart to update' })).toBeVisible();
	});

	test('the switches save, and the buttons open What’s new', async ({ page }) => {
		await openApp(page, '/settings');
		await card(page).getByRole('switch', { name: 'Check for updates automatically' }).click();
		await card(page).getByRole('switch', { name: 'Show what’s new after an update' }).click();
		await expect.poll(() => settingsPatches(page)).toContainEqual({ autoCheckUpdates: false });
		await expect.poll(() => settingsPatches(page)).toContainEqual({ whatsNewAfterUpdate: false });

		await card(page)
			.getByRole('button', { name: `What’s new in ${APP_VERSION}` })
			.click();
		await expect(whatsNew(page)).toBeVisible();
		await page.keyboard.press('Escape');
		await card(page).getByRole('button', { name: 'Release history' }).click();
		await expect(whatsNew(page).getByRole('complementary', { name: 'All releases' })).toBeVisible();
	});

	test('the simulated source is chosen in the Developer card', async ({ page }) => {
		await page.addInitScript(() => localStorage.setItem('developerMode', 'true'));
		await openApp(page, '/settings', { settings: { autoCheckUpdates: false } });
		await page.getByLabel('Update source', { exact: true }).click();
		await page.getByRole('option', { name: 'Simulated: Update available' }).click();
		await card(page).getByRole('button', { name: 'Check for updates' }).click();
		await expect(status(page)).toContainText('1.01b is available');
	});
});
