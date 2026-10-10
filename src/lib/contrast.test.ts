import { describe, expect, it } from 'vitest';
// @ts-expect-error -- @types/node is not installed; node:fs works at runtime under vitest.
import { readFileSync } from 'node:fs';

// The scheme blocks live in src/themes/ (imported by app.css); the Nord defaults stay in app.css.
const CSS: string = [
	readFileSync(new URL('../themes/catppuccin.css', import.meta.url), 'utf8'),
	readFileSync(new URL('../themes/islands.css', import.meta.url), 'utf8')
].join('\n');
const CONSTANTS: string = readFileSync(new URL('./constants.ts', import.meta.url), 'utf8');

/** WCAG 2.x relative luminance and contrast ratio for #rrggbb values. */
const luminance = (hex: string) => {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const c = parseInt(hex.slice(i, i + 2), 16) / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
};

/** The `--name: #hex;` declarations inside one selector's block, keyed by name. */
const block = (selector: string): Record<string, string> => {
	const start = CSS.indexOf(`${selector} {`);
	if (start < 0) throw new Error(`no block for ${selector}`);
	const body = CSS.slice(start, CSS.indexOf('}', start));
	return Object.fromEntries(
		[...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]])
	);
};

/** Background swatch and ink pairs as constants.ts writes them (`bg-nordN text-<ink>`). */
const pairs = (re: RegExp) => [...CONSTANTS.matchAll(re)].map((m) => ({ bg: m[1], ink: m[2] }));
const badgePairs = pairs(/bg-(nord\d+)\s+text-(swatch-on[\w-]*|nord\d+)/g);
const darkPairs = pairs(/dark:bg-(nord\d+)\s+dark:text-(nord\d+)/g);
const inkVar = (ink: string) => (ink.startsWith('nord') ? `swatch-${ink}` : ink);

/*
 * Nord (:root) is not asserted: its fixed palette misses 4.5 on these pairs and must stay
 * pixel-identical. nord10 on swatch-on-10 3.50, nord11 on swatch-on 3.05,
 * nord12 on swatch-on 4.39, nord15 on swatch-on 4.41.
 */

// The user decided the themes stay as specified (official palette colours); readability is handled per case later.
/** Pairs below 4.5 by decision: scheme name, background swatch, ink class, measured ratio. */
const KNOWN_LOW: { scheme: string; swatch: string; ink: string; ratio: number }[] = [
	{ scheme: 'Latte', swatch: 'nord9', ink: 'swatch-on-nord9', ratio: 4.34 }
];

describe('badge text contrast (Catppuccin and Islands)', () => {
	it.each([
		['Mocha', ":root[data-scheme='catppuccin']", [...badgePairs, ...darkPairs]],
		['Latte', ":root[data-scheme='catppuccin'][data-theme='light']", badgePairs],
		['Islands Dark', ":root[data-scheme='islands']", [...badgePairs, ...darkPairs]],
		['Islands Light', ":root[data-scheme='islands'][data-theme='light']", badgePairs]
	])(
		'%s: every badge swatch/ink pair is at least 4.5:1 unless listed as knownLow',
		(name, selector, list) => {
			const vars = block(selector);
			const known = KNOWN_LOW.filter((k) => k.scheme === name);
			const measured = list.map(({ bg, ink }) => {
				const inkHex = vars[inkVar(ink)] ?? vars['swatch-on'];
				return { bg, ink, raw: ratio(vars[`raw-swatch-${bg}`] ?? vars[`swatch-${bg}`], inkHex) };
			});
			for (const { bg, ink, raw } of measured) {
				const entry = known.find((k) => k.swatch === bg && k.ink === ink);
				if (entry) {
					expect(
						raw,
						`${bg} on ${ink} is listed as knownLow but is no longer below 4.5`
					).toBeLessThan(4.5);
					expect(Math.round(raw * 100) / 100, `${bg} on ${ink} knownLow ratio`).toBe(entry.ratio);
				} else {
					expect(raw, `${bg} on ${ink}`).toBeGreaterThanOrEqual(4.5);
				}
			}
			for (const k of known) {
				expect(
					measured.some((m) => m.bg === k.swatch && m.ink === k.ink),
					`knownLow ${k.swatch} on ${k.ink} is not a ${name} pair`
				).toBe(true);
			}
		}
	);
});
