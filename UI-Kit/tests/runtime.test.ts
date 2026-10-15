/** Unit tests of the run-time kit reader of a built showcase (`src/lib/kit/runtime.ts`, `scripts/read-kits.ts`). */
import { describe, expect, test } from 'bun:test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RENDER_FAILED, isFallback, renderIssue } from '../src/lib/kit/bundle';
import { kitDirsOf, readKitFiles, staleProblem } from '../src/lib/kit/runtime';
import { readKits } from '../scripts/read-kits';

const files = { 'kits/kit/manifest.json': '{}' };
const fetchOk = async () => ({ ok: true, json: async () => files });

describe('readKitFiles', () => {
	test('the dev server reads nothing (its globs are live)', async () => {
		let called = false;
		const fetch = async () => ((called = true), { ok: true, json: async () => files });
		expect(await readKitFiles({ dev: true, fetch })).toBeNull();
		expect(called).toBe(false);
	});
	test('Tauri uses read_kits, a browser the endpoint', async () => {
		expect(await readKitFiles({ dev: false, invoke: async () => files, fetch: fetchOk })).toEqual(
			files
		);
		expect(await readKitFiles({ dev: false, fetch: fetchOk })).toEqual(files);
	});
	test('no reader answering (static host, error) falls back to the build-time globs', async () => {
		expect(
			await readKitFiles({ dev: false, fetch: async () => ({ ok: false, json: async () => 0 }) })
		).toBeNull();
		const fail = async () => {
			throw new Error('down');
		};
		expect(await readKitFiles({ dev: false, fetch: fail })).toBeNull();
		expect(await readKitFiles({ dev: false, invoke: fail, fetch: fetchOk })).toBeNull();
	});
});

describe('kit folders and stale components', () => {
	test('kitDirsOf lists kit and valid imported kits only', () => {
		expect(
			kitDirsOf([
				'kits/a/manifest.json',
				'/kits/b-2/values/colors.json',
				'kits/Bad Name/manifest.json',
				'kits/default/manifest.json'
			])
		).toEqual(['kits/kit', 'kits/a', 'kits/b-2']);
	});
	test('a component added or changed after the build is reported', () => {
		expect(staleProblem(undefined, 'x')).toBeNull();
		expect(staleProblem('a\r\nb', 'a\nb')).toBeNull();
		expect(staleProblem('x', undefined)).toContain('added after this build');
		expect(staleProblem('x', 'y')).toContain('changed after this build');
	});
	test('a render failure is a fallback issue', () => {
		const i = renderIssue('panel.Card', new Error('boom'));
		expect(i.problem.startsWith(RENDER_FAILED)).toBe(true);
		expect(i.problem).toContain('boom');
		expect(isFallback(i)).toBe(true);
	});
});

describe('readKits (dev/preview endpoint)', () => {
	test('reads kit files of valid kits/<slug>/ only, not the default', async () => {
		const root = join(import.meta.dir, '.tmp', 'read-kits');
		rmSync(root, { recursive: true, force: true });
		const put = (p: string, c = 'x') => {
			mkdirSync(join(root, p, '..'), { recursive: true });
			writeFileSync(join(root, p), c);
		};
		put('kits/kit/manifest.json', '{}');
		put('kits/kit/values/colors.json');
		put('kits/kit/components/Card.svelte');
		put('kits/kit/components/notes.txt');
		put('kits/mine/values/fonts.json');
		put('kits/Bad Name/manifest.json');
		put('kits/default/manifest.json');
		const out = await readKits(root);
		expect(Object.keys(out).sort()).toEqual([
			'kits/kit/components/Card.svelte',
			'kits/kit/manifest.json',
			'kits/kit/values/colors.json',
			'kits/mine/values/fonts.json'
		]);
		expect(out['kits/kit/manifest.json']).toBe('{}');
		rmSync(root, { recursive: true, force: true });
	});
});
