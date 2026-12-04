import { mkdirSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { clock, toDateKey } from '../src/lib/dates';
import { NEW_TAG_COLORS } from '../src/lib/tagColors';
import { SEQUENCE_IDS } from '../src/lib/hints/sequences';
import { timelineRulesScript } from './fake/timelineRules';
import { installFakeBackend, seedFixture, type FakeHandle, type Fixture } from './fake-backend';

declare global {
	interface Window {
		__fake: FakeHandle;
	}
}

/** Local YYYY-MM-DD of the machine the tests run on (the page shares its time zone). */
export const localDateKey = (d = new Date()) => toDateKey(d);

/** Local HH:MM of an ISO time. */
export const clockOf = (iso: string) => clock(new Date(iso));

/** A kanban column by its name. */
export const column = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

/** Pixels per minute of a timeline block that lasts `minutes` (the scale depends on the time of day). */
export async function pxPerMin(block: Locator, minutes: number) {
	return (await block.boundingBox())!.width / minutes;
}

/**
 * Presses the middle of a timeline `handle` and drags it `minutes` right (negative: left).
 * `release: false` leaves the button down, so the drag label can be read; returns the press point.
 */
export async function dragHandleBy(
	page: Page,
	handle: Locator,
	minutes: number,
	pxPerMinute: number,
	{ release = true, steps = 6 } = {}
) {
	const box = (await handle.boundingBox())!;
	await dragBy(page, handle, minutes * pxPerMinute, { release, steps });
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Presses the middle of `locator` and drags it `dx` pixels right in `steps` moves; `release: false` keeps the button down. */
export async function dragBy(
	page: Page,
	locator: Locator,
	dx: number,
	{ steps = 6, release = true } = {}
) {
	const b = (await locator.boundingBox())!;
	const x = b.x + b.width / 2;
	const y = b.y + b.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + dx, y, { steps });
	if (release) await page.mouse.up();
}

/** Gives task `taskId` of `fixture` a stretch `start`-`end` (HH:MM) of `today`; `planEnd` makes the rest of it planned. */
export function addStretch(
	fixture: Fixture,
	today: string,
	taskId: string,
	start: string,
	end: string,
	planEnd?: string
) {
	fixture.tasks
		.find((t) => t.id === taskId)!
		.stretches.push({
			start: `${today}T${start}:00`,
			end: `${today}T${end}:00`,
			...(planEnd ? { planEnd: `${today}T${planEnd}:00` } : {})
		});
}

/** Minutes since midnight of an HH:MM time. */
const minutes = (hhmm: string) => {
	const [h, m] = hhmm.split(':').map(Number);
	return h * 60 + m;
};

/** A tracked in-progress task of `today` with one stretch per `spans` pair (HH:MM, HH:MM), tracked for their total; not yet in the fixture. */
export function trackedTask(
	fixture: Fixture,
	today: string,
	p: { id: string; title: string; tagIds: string[]; spans: [string, string][] }
) {
	return {
		...fixture.tasks[0],
		id: p.id,
		title: p.title,
		date: today,
		status: 'in-progress' as const,
		tagIds: p.tagIds,
		tracked: true,
		trackedSecs: p.spans.reduce((sum, [from, to]) => sum + (minutes(to) - minutes(from)) * 60, 0),
		stretches: p.spans.map(([from, to]) => ({
			start: `${today}T${from}:00`,
			end: `${today}T${to}:00`
		}))
	};
}

/** The timeline strip (a list named "Timeline …"); `scope` narrows it to a part of the page. */
export const timelineStrip = (scope: Page | Locator, name: RegExp = /timeline/i) =>
	scope.getByRole('list', { name });

/** The timeline strip of a task page or panel: the list named "Timeline of …". */
export const taskStrip = (scope: Page | Locator) => timelineStrip(scope, /^Timeline of/);

/** A copy of a task in the fake backend, found by its id or its title. */
export const fakeTask = (page: Page, idOrTitle: string) =>
	page.evaluate((k) => window.__fake.tasks.find((t) => t.id === k || t.title === k)!, idOrTitle);

/** The timer of the fake backend (null when none runs). */
export const fakeTimer = (page: Page) => page.evaluate(() => window.__fake.timer);

/** The task card (the `group` wrapper) whose title link is `title`. */
export const taskCard = (page: Page, title: string) =>
	page.locator('.group').filter({ has: page.getByRole('link', { name: title, exact: true }) });

/** Hints on with every sequence seen: what specs start with unless they test the hints. */
export const ALL_HINTS_SEEN = { on: true, seen: [...SEQUENCE_IDS] };

const errors = new WeakMap<Page, string[]>();

/** Uncaught page errors and `console.error` lines seen since `openApp`. */
export function pageErrors(page: Page): string[] {
	return errors.get(page) ?? [];
}

/**
 * Installs the fake backend, goes to `path` and waits until the app has read its stores.
 * `fixture` defaults to the seed data for `today` (default: the real today); pass `emptyFixture()` for none.
 * `hints` is the saved onboarding state; by default every sequence is seen, so no hint covers the page
 * (`null`: none saved, a fresh install; `{ on: true, seen: [...] }` to meet the others).
 * The browser clock starts at 11:30 local time on `today`, so the time of day never depends on when
 * the tests run; time keeps flowing from there, so timers (tooltips, transitions) run as usual.
 */
export async function openApp(
	page: Page,
	path: string,
	options: {
		fixture?: Fixture;
		today?: string;
		tick?: boolean;
		/** Stored settings that differ from the defaults (see `FakeOptions.settings`). */
		settings?: Record<string, unknown>;
		hints?: { on: boolean; seen: string[] } | null;
	} = {}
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
		options: {
			today,
			tick: options.tick ?? false,
			tagColors: NEW_TAG_COLORS,
			settings: options.settings,
			hints: options.hints === undefined ? ALL_HINTS_SEEN : options.hints
		}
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

/** Screenshot (full page, or of a locator) to e2e/screenshots/<project>/<name>.png, overwritten each run. */
export async function shot(page: Page | Locator, name: string) {
	const dir = `e2e/screenshots/${test.info().project.name}`;
	mkdirSync(dir, { recursive: true });
	const path = `${dir}/${name}.png`;
	if ('goto' in page) await page.screenshot({ path, fullPage: true });
	else await page.screenshot({ path });
}

/** The Daily tab's h1 reads "<weekday> <day> <month> <year>" (see src/routes/(main)/today/+page.svelte). */
export const TODAY_HEADING = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) /;

/** Emits the backend's timer-tick for a task running (not a break), as the timer does once a second. */
export async function emitTick(
	page: Page,
	tick: { taskId: string; elapsedSecs: number; plannedSecs: number }
) {
	await page.evaluate(
		(t) => window.__fake.emit('timer-tick', { ...t, isBreak: false, resumeTaskId: null }),
		tick
	);
}
