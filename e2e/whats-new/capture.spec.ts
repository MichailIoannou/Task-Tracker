// Captures the media of the bundled What's new notes (src/lib/updates/releases.ts) from the app with the
// faked backend: one dark and one light copy of each, as the notes show the copy matching the app's theme.
// Skipped in normal runs; to refresh the media, run
//   CAPTURE_WHATS_NEW=1 bunx playwright test --project=whats-new
// The clips are encoded with ffmpeg (Playwright's bundled build on Windows, or FFMPEG=<path>): frames come
// from a CDP screencast, resampled to a fixed frame rate, so no screen recorder is needed.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { test, type Browser, type Locator, type Page } from '@playwright/test';
import { openApp, taskCard } from '../helpers';
import { seedFixture, type Fixture } from '../fake-backend';

const OUT = 'static/whats-new';
const TODAY = '2026-12-02';
const THEMES = ['dark', 'light'] as const;
type Theme = (typeof THEMES)[number];
const FPS = 20;

test.skip(
	!process.env.CAPTURE_WHATS_NEW,
	'Set CAPTURE_WHATS_NEW=1 to refresh the What’s new media.'
);
test.describe.configure({ timeout: 120_000 });
test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

/** The seed data with tidy titles (the seed's long ones test wrapping) and a day started at 8:00. */
function fixture(): Fixture {
	const f = seedFixture(TODAY);
	for (const task of f.tasks) {
		if (task.title.startsWith('Prepare the quarterly')) task.title = 'Plan the quarter';
		if (task.title.startsWith('Plan the weekend trip')) task.title = 'Plan the weekend trip';
	}
	f.day = { date: TODAY, startedAt: `${TODAY}T08:00:00`, frozenSince: null };
	return f;
}

function ffmpeg(): string {
	if (process.env.FFMPEG) return process.env.FFMPEG;
	const root = join(homedir(), 'AppData/Local/ms-playwright');
	const dir = existsSync(root) && readdirSync(root).find((d) => d.startsWith('ffmpeg'));
	const exe = dir && join(root, dir, 'ffmpeg-win64.exe');
	return exe && existsSync(exe) ? exe : 'ffmpeg';
}

// A visible cursor, so the clip shows where each click lands.
const CURSOR = `addEventListener('DOMContentLoaded', () => {
	const c = document.createElement('div');
	c.style.cssText = 'position:fixed;z-index:2147483647;left:0;top:0;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(255,255,255,.85);box-shadow:0 0 0 2px rgba(46,52,64,.6),0 2px 6px rgba(0,0,0,.4);pointer-events:none;transition:transform .15s';
	document.body.appendChild(c);
	addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
	addEventListener('mousedown', () => (c.style.transform = 'scale(.7)'), true);
	addEventListener('mouseup', () => (c.style.transform = ''), true);
});`;

async function open(browser: Browser, theme: Theme, path: string, cursor: boolean) {
	const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
	const page = await context.newPage();
	await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
	if (cursor) await page.addInitScript({ content: CURSOR });
	await openApp(page, path, { fixture: fixture(), today: TODAY, tick: true });
	return { context, page };
}

/** Moves the cursor smoothly onto the element, then clicks it. */
async function glide(page: Page, target: Locator) {
	const box = (await target.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 25 });
	await page.waitForTimeout(250);
	await target.click();
	await page.waitForTimeout(700);
}

async function record(
	browser: Browser,
	theme: Theme,
	name: string,
	run: (page: Page, poster: () => void) => Promise<void>
) {
	const { context, page } = await open(browser, theme, '/today', true);
	await page.mouse.move(900, 300);
	await page.waitForTimeout(500);
	const cdp = await context.newCDPSession(page);
	const frames: { t: number; data: Buffer }[] = [];
	cdp.on('Page.screencastFrame', (f) => {
		frames.push({ t: Date.now(), data: Buffer.from(f.data, 'base64') });
		void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
	});
	const t0 = Date.now();
	await cdp.send('Page.startScreencast', {
		format: 'jpeg',
		quality: 85,
		maxWidth: 1280,
		maxHeight: 800
	});
	await page.waitForTimeout(600);
	let posterAt = -1;
	await run(page, () => (posterAt = frames.length - 1));
	await page.waitForTimeout(1200);
	const t1 = Date.now();
	await cdp.send('Page.stopScreencast');
	await context.close();
	// Each tick of the fixed frame rate shows the latest frame at or before it.
	const ticks: Buffer[] = [];
	let i = 0;
	for (let t = t0; t <= t1; t += 1000 / FPS) {
		while (i + 1 < frames.length && frames[i + 1].t <= t) i++;
		ticks.push(frames[i].data);
	}
	const file = `${OUT}/${name}-${theme}`;
	const encoded = spawnSync(
		ffmpeg(),
		[
			'-y',
			'-loglevel',
			'error',
			'-f',
			'image2pipe',
			'-framerate',
			String(FPS),
			'-c:v',
			'mjpeg',
			'-i',
			'pipe:0',
			'-c:v',
			'libvpx',
			'-b:v',
			'700k',
			'-crf',
			'12',
			'-auto-alt-ref',
			'0',
			`${file}.webm`
		],
		{ input: Buffer.concat(ticks), maxBuffer: 1 << 30 }
	);
	if (encoded.status !== 0) throw new Error(String(encoded.stderr));
	// The poster: the frame `run` marked, else one near the end.
	writeFileSync(
		`${file}.jpg`,
		frames[posterAt >= 0 ? posterAt : Math.floor(frames.length * 0.85)].data
	);
}

for (const theme of THEMES) {
	test(`tracking clip (${theme})`, async ({ browser }) => {
		await record(browser, theme, 'tracking', async (page, poster) => {
			await glide(
				page,
				taskCard(page, 'Review pull requests').getByRole('button', { name: 'Start timer' })
			);
			// Off the cards, so no hover or tooltip covers the poster.
			await page.mouse.move(640, 560, { steps: 20 });
			await page.waitForTimeout(1500);
			poster();
			await page.waitForTimeout(1000);
			await glide(page, page.getByRole('button', { name: 'Start break' }));
			await page.waitForTimeout(1800);
			await glide(page, page.getByRole('button', { name: 'Resume task' }));
			await page.waitForTimeout(1000);
		});
	});

	test(`weekly image (${theme})`, async ({ browser }) => {
		const { context, page } = await open(browser, theme, '/weekly', false);
		await page.waitForTimeout(800);
		await page.screenshot({ path: `${OUT}/weekly-${theme}.jpg`, type: 'jpeg', quality: 82 });
		await context.close();
	});
}
