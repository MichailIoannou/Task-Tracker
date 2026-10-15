/** Unit tests of the kit logic (`bun test`), on the fixture kits of fixtures/ (`bun scripts/make-fixtures.ts`). */
import { describe, expect, test } from 'bun:test';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';
import {
	checkBundle,
	fillValues,
	isDeletableKit,
	isFallback,
	missingNames,
	isWritableKit,
	loadComponent,
	manifestIssues,
	slugOf,
	summarize,
	type Issue,
	type Manifest
} from '../src/lib/kit/bundle';
import { colorsCss } from '../src/lib/kit/themeCss';
import type { KitValues } from '../src/lib/kit/types';

const root = join(import.meta.dir, '..');
const readJson = (p: string) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const required = (readJson('kits/default/manifest.json') as Manifest).elements;
const defaults = {
	fonts: readJson('kits/default/values/fonts.json'),
	colors: readJson('kits/default/values/colors.json'),
	components: readJson('kits/default/values/components.json')
} as KitValues;
const names = (issues: Issue[]) => new Set(issues.map((i) => i.name));

describe('kit folders', () => {
	test('the default kit can never be written or deleted', () => {
		expect(isWritableKit('kits/default')).toBe(false);
		expect(isDeletableKit('kits/default')).toBe(false);
		expect(isWritableKit('kits/../default')).toBe(false);
		expect(isWritableKit('kit')).toBe(false);
		expect(isWritableKit('kits/a/b')).toBe(false);
	});
	test('kits/kit is writable but not deletable; imported kits are both', () => {
		expect(isWritableKit('kits/kit')).toBe(true);
		expect(isDeletableKit('kits/kit')).toBe(false);
		expect(isWritableKit('kits/my-kit')).toBe(true);
		expect(isDeletableKit('kits/my-kit')).toBe(true);
	});
	test('slugOf makes a safe folder name', () => {
		expect(slugOf('My Kit!')).toBe('my-kit');
		expect(slugOf('../default-kit')).toBe('default-kit');
		expect(isWritableKit(`kits/${slugOf('../..')}`)).toBe(true);
		expect(slugOf('Default')).not.toBe('default');
		expect(slugOf('kit')).not.toBe('kit');
	});
});

describe('the default kit', () => {
	test('is complete against its own manifest', () => {
		const issues: Issue[] = [];
		fillValues(defaults, defaults, issues);
		expect(issues).toEqual([]);
		expect(manifestIssues(readJson('kits/default/manifest.json'), required)).toEqual([]);
	});
});

describe('incomplete fixture', () => {
	const check = checkBundle(readJson('fixtures/incomplete.kit.json'), required, defaults);
	if (!check.ok) throw new Error(check.error);
	const missing = names(check.missing);

	test('imports under its own folder name', () => expect(check.slug).toBe('incomplete-fixture'));
	test('names missing from the manifest are reported', () => {
		for (const n of ['control.Tabs', 'panel.TagBadge', 'font.xl'])
			expect(missing.has(n)).toBe(true);
	});
	test('missing component files are reported', () => {
		expect(check.missing).toContainEqual({
			name: 'button.TimerButton',
			problem: 'component file missing, using default'
		});
	});
	test('missing values are reported per element, with the path to copy', () => {
		const ring = check.missing.filter((i) => i.name === 'color.ring');
		expect(ring.length).toBe(6); // 3 schemes x 2 modes
		expect(ring[0].path).toEqual(['colors', 'nord', 'dark', 'roles', 'ring']);
		// values/components.json is missing as a whole: every component element with design values is listed.
		for (const n of Object.keys(defaults.components)) expect(missing.has(n)).toBe(true);
	});
	test('present elements are not reported', () => {
		for (const n of ['font.xs', 'font.family.mono', 'color.card'])
			expect(missing.has(n)).toBe(false);
	});
	test('the summary lists each element once', () => {
		const lines = summarize(check.missing);
		expect(lines.filter((l) => l.startsWith('color.ring:'))).toEqual([
			'color.ring: value missing in kit, using default'
		]);
	});
	test('fallback fills the defaults in', () => {
		const filled = fillValues(check.bundle.values, defaults, []);
		expect(filled.fonts.scale.xl).toEqual(defaults.fonts.scale.xl);
		expect(filled.colors.nord.dark.roles.ring).toBe(defaults.colors.nord.dark.roles.ring);
		expect(filled.components).toEqual(defaults.components);
	});
});

describe('names missing from the manifest', () => {
	test('take the default value even when the kit has one (name removed, value kept)', () => {
		const manifest = readJson('kits/default/manifest.json');
		manifest.elements = manifest.elements.filter((e: { name: string }) => e.name !== 'font.xs');
		const values = structuredClone(defaults);
		values.fonts.scale.xs.size = 9; // the kit's own value, kept in the file
		values.fonts.scale.sm.size = 8; // in the manifest: the kit's value is used
		const issues: Issue[] = [];
		const filled = fillValues(values, defaults, issues, missingNames(manifest, required));
		expect(filled.fonts.scale.xs).toEqual(defaults.fonts.scale.xs);
		expect(filled.fonts.scale.sm.size).toBe(8);
		expect(issues).toEqual([
			{
				name: 'font.xs',
				problem: 'not in the kit manifest (fonts.scale.xs), using default',
				path: ['fonts', 'scale', 'xs']
			}
		]);
		// The import check agrees with the loader.
		const check = checkBundle(
			{ format: 'ui-kit', name: 'x', manifest, values, components: {} },
			required,
			defaults
		);
		if (!check.ok) throw new Error(check.error);
		expect(summarize(check.missing.filter((i) => i.name === 'font.xs'))).toEqual([
			'font.xs: not in the kit manifest, using default'
		]);
	});
	test('unknown names are ignored, not counted as fallbacks', () => {
		const manifest = readJson('kits/default/manifest.json');
		manifest.elements.push({ name: 'panel.Nope' });
		const issues = manifestIssues(manifest, required);
		expect(issues).toEqual([{ name: 'panel.Nope', problem: 'unknown element name, ignored' }]);
		expect(issues.filter(isFallback)).toEqual([]);
	});
});

describe('broken fixture', () => {
	const bundle = readJson('fixtures/broken.kit.json');
	const check = checkBundle(bundle, required, defaults);
	if (!check.ok) throw new Error(check.error);

	test('is complete on paper (the breakage shows only when loading)', () => {
		expect(check.missing).toEqual([]);
	});
	test('its broken components still compile, so a build with the kit imported does not fail', () => {
		for (const f of ['components/Card.svelte', 'components/Toggle.svelte'])
			expect(() => compile(bundle.components[f], { filename: f })).not.toThrow();
	});
	test('its Card, compiled and imported, fails to load and is treated as missing', async () => {
		const tmp = join(root, 'tests/.tmp');
		mkdirSync(tmp, { recursive: true });
		const file = join(tmp, `Card-${Date.now()}.js`);
		const { js } = compile(bundle.components['components/Card.svelte'], {
			filename: 'Card.svelte',
			generate: 'client'
		});
		writeFileSync(file, js.code);
		try {
			const r = await loadComponent(() => import(file));
			expect(r).toBe('failed to load: broken fixture: Card fails to load');
		} finally {
			rmSync(tmp, { recursive: true, force: true });
		}
	});
	test('a component that fails to load is treated as missing, with its error', async () => {
		const r = await loadComponent(() =>
			Promise.reject(new Error('broken fixture: Card fails to load'))
		);
		expect(r).toBe('failed to load: broken fixture: Card fails to load');
		expect(await loadComponent(undefined)).toBe('file missing');
		expect(await loadComponent(() => Promise.resolve({ default: 'ok' }))).toBe('ok');
	});
});

describe('kit files that are not kits', () => {
	test('are refused', () => {
		expect(checkBundle({ name: 'x' }, required, defaults).ok).toBe(false);
		expect(checkBundle({ format: 'ui-kit' }, required, defaults).ok).toBe(false);
		const bad = { format: 'ui-kit', name: 'x', components: { '../evil.svelte': '' } };
		expect(checkBundle(bad, required, defaults).ok).toBe(false);
	});
	test('a kit with no manifest falls back entirely and says so', () => {
		const check = checkBundle({ format: 'ui-kit', name: 'Empty' }, required, defaults);
		if (!check.ok) throw new Error(check.error);
		expect(names(check.missing).has('manifest')).toBe(true);
		expect(check.missing.filter((i) => i.problem.startsWith('component file missing')).length).toBe(
			required.filter((e) => e.kind === 'component').length
		);
	});
	test('files exported under the old format id still import', () => {
		const check = checkBundle({ format: 'task-tracker-ui-kit', name: 'Old' }, required, defaults);
		expect(check.ok).toBe(true);
		if (check.ok) expect(check.bundle.format).toBe('ui-kit');
	});
});

describe('colorsCss scope (safety switch)', () => {
	const rules = (css: string) => css.trim().split('\n');
	test('a scoped block applies only under the scope', () => {
		const scoped = rules(colorsCss(defaults.colors, '.kit-safe'));
		expect(scoped.length).toBeGreaterThan(0);
		for (const r of scoped)
			expect(r).toMatch(/^html:root\[data-scheme='\w+'\]\[data-theme='\w+'\] \.kit-safe \{/);
	});
	test('draft colours stay on the page outside the scope', () => {
		const draft = structuredClone(defaults.colors);
		draft.nord.dark.roles.background = '#123456';
		const page = rules(colorsCss(draft));
		const nordDark = page.find((r) =>
			r.startsWith("html:root[data-scheme='nord'][data-theme='dark'] {")
		);
		expect(nordDark).toContain('#123456');
		for (const r of page) expect(r).not.toContain('.kit-safe');
		expect(colorsCss(defaults.colors, '.kit-safe')).not.toContain('#123456');
	});
});
