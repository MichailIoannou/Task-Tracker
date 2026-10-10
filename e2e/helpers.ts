import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { timelineRulesScript } from './fake/timelineRules';
import { installFakeBackend, seedFixture, type FakeHandle, type Fixture } from './fake-backend';

declare global {
	interface Window {
		__fake: FakeHandle;
	}
}

/** Local YYYY-MM-DD of the machine the tests run on (the page shares its time zone). */
export function localDateKey(d = new Date()): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const errors = new WeakMap<Page, string[]>();

/** Uncaught page errors and `console.error` lines seen since `openApp`. */
export function pageErrors(page: Page): string[] {
	return errors.get(page) ?? [];
}

/**
 * Installs the fake backend, goes to `path` and waits until the app has read its stores.
 * `fixture` defaults to the seed data for `today` (default: the real today); pass `emptyFixture()` for none.
 * The browser clock starts at 11:30 local time on `today`, so the time of day never depends on when
 * the tests run; time keeps flowing from there, so timers (tooltips, transitions) run as usual.
 */
export async function openApp(
	page: Page,
	path: string,
	options: { fixture?: Fixture; today?: string; tick?: boolean } = {}
) {
	const today = options.today ?? localDateKey();
	await page.clock.install({ time: new Date(`${today}T11:30:00`) });

	const seen: string[] = [];
	errors.set(page, seen);
	page.on('pageerror', (e) => seen.push('pageerror: ' + e.message));
	page.on('console', (m) => {
		if (m.type() === 'error') seen.push('console.error: ' + m.text());
	});

	await page.addInitScript({ content: timelineRulesScript() });
	await page.addInitScript(installFakeBackend, {
		fixture: options.fixture ?? seedFixture(today),
		options: { today, tick: options.tick ?? false }
	});
	await page.goto(path);
	await page.waitForFunction(() => {
		const cmds = window.__fake?.calls.map((c) => c.cmd) ?? [];
		return ['get_tasks', 'get_tags', 'get_timer', 'get_day'].every((c) => cmds.includes(c));
	});
	// Let the stores' updates reach the DOM.
	await page.evaluate(
		() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
	);
}

/** The commands the page has sent so far, optionally only one kind. */
export function calls(page: Page, cmd?: string) {
	return page.evaluate((c) => window.__fake.calls.filter((x) => !c || x.cmd === c), cmd);
}

/** Fails if the page scrolls sideways or any visible element sticks out past the right edge. */
export async function expectNoHorizontalOverflow(page: Page) {
	const report = await page.evaluate(() => {
		const vw = document.documentElement.clientWidth;
		const doc = document.documentElement.scrollWidth;
		const clipped = (el: Element) => {
			for (let p = el.parentElement; p; p = p.parentElement) {
				const o = getComputedStyle(p).overflowX;
				if (o !== 'visible') return true;
			}
			return false;
		};
		const offenders: string[] = [];
		for (const el of document.body.querySelectorAll('*')) {
			const r = el.getBoundingClientRect();
			if (r.width === 0 || r.height === 0) continue;
			const style = getComputedStyle(el);
			if (style.visibility === 'hidden' || style.display === 'none') continue;
			if (r.right > vw + 1 && !clipped(el)) {
				const cls = typeof el.className === 'string' ? el.className : '';
				offenders.push(`<${el.tagName.toLowerCase()} class="${cls}"> right=${Math.round(r.right)}`);
			}
			if (offenders.length >= 5) break;
		}
		return { vw, doc, offenders };
	});
	expect(
		report.doc,
		`document scrollWidth ${report.doc} > viewport ${report.vw}`
	).toBeLessThanOrEqual(report.vw);
	expect(report.offenders, 'elements wider than the viewport').toEqual([]);
}

/** Full-page screenshot to e2e/screenshots/<project>/<name>.png, overwritten each run. */
export async function shot(page: Page, name: string) {
	const dir = `e2e/screenshots/${test.info().project.name}`;
	mkdirSync(dir, { recursive: true });
	await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}
