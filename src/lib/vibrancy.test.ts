import { describe, expect, it } from 'vitest';
// @ts-expect-error -- @types/node is not installed; node:fs works at runtime under vitest.
import { readFileSync } from 'node:fs';

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8');
const APP = read('../app.css');
const SCHEMES: [string, string][] = [
	['Nord', APP],
	['Catppuccin', read('../themes/catppuccin.css')],
	['Islands', read('../themes/islands.css')]
];
const ACCENTS = [7, 8, 9, 10, 11, 12, 13, 14, 15];

describe('vibrancy', () => {
	it.each(SCHEMES)('%s defines all nine raw accent swatches and no used ones', (_n, css) => {
		for (const n of ACCENTS) {
			expect(css, `raw nord${n}`).toMatch(new RegExp(`--raw-swatch-nord${n}:\\s*#[0-9a-f]{6};`));
			expect(css, `used nord${n} must not be a literal`).not.toMatch(
				new RegExp(`--swatch-nord${n}:\\s*#`)
			);
		}
	});

	it.each(SCHEMES.slice(1))('%s defines raw primary, accent, ring and destructive', (_n, css) => {
		for (const k of ['primary', 'accent', 'ring', 'destructive']) {
			expect(css).toMatch(new RegExp(`--raw-${k}:\\s*#[0-9a-f]{6};`));
		}
	});

	it('derives the used swatches in one place, from the raw ones', () => {
		for (const n of ACCENTS) {
			const derived = new RegExp(
				`--swatch-nord${n}:\\s*oklch\\(from var\\(--raw-swatch-nord${n}\\) l calc\\(c \\* var\\(--vibrancy-scale\\)\\) h\\);`,
				'g'
			);
			expect(APP.match(derived)?.length, `nord${n} derived once`).toBe(1);
			for (const [, css] of SCHEMES.slice(1)) expect(css).not.toMatch(derived);
		}
		expect(APP.match(/--vibrancy-scale:/g)?.length).toBe(1);
	});
});
