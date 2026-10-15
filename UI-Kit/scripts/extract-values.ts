/**
 * One-off: reads the theme CSS (src/app.css + src/themes/*.css, copied from Task Tracker) and writes the
 * plain colour values per scheme and mode to kits/kit/values/colors.json. Run with `bun run extract-values`.
 * Re-running overwrites kits/kit/values/colors.json (not kits/default/).
 */
import { readFileSync, writeFileSync } from 'node:fs';

const css = ['src/app.css', 'src/themes/catppuccin.css', 'src/themes/islands.css']
	.map((f) => readFileSync(f, 'utf8'))
	.join('\n')
	.replace(/\/\*[\s\S]*?\*\//g, '');

type Decls = Record<string, string>;
const blocks: { selector: string; decls: Decls }[] = [];
for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
	const selector = m[1].split(';').pop()!.trim();
	if (!selector.startsWith(':root')) continue;
	const decls: Decls = {};
	for (const d of m[2].split(';')) {
		const i = d.indexOf(':');
		if (i < 0) continue;
		decls[d.slice(0, i).trim()] = d
			.slice(i + 1)
			.replace(/\s+/g, ' ')
			.replace(/\( /g, '(')
			.replace(/ \)/g, ')')
			.trim();
	}
	blocks.push({ selector, decls });
}

function cascade(scheme: string, mode: string): Decls {
	const out: Decls = {};
	const applies = (s: string) => {
		if (s === ':root') return true;
		if (s === ":root[data-theme='light']") return mode === 'light';
		if (s === ":root[data-scheme]:not([data-scheme='nord'])") return scheme !== 'nord';
		if (s === `:root[data-scheme='${scheme}']`) return true;
		if (s === `:root[data-scheme='${scheme}'][data-theme='light']`) return mode === 'light';
		return false;
	};
	for (const b of blocks) if (applies(b.selector)) Object.assign(out, b.decls);
	return out;
}

function resolve(v: string, d: Decls, depth = 0): string {
	if (depth > 10) return v;
	const mix = v.match(
		/^color-mix\(in oklab, (.+?) calc\(100% - var\(--contrast-up\)\), var\(--(surface|text)-up\)\)$/
	);
	if (mix) return resolve(mix[1], d, depth + 1);
	const ref = v.match(/^var\(--([\w-]+)(?:, (.+))?\)$/);
	if (ref) {
		let name = ref[1];
		if (name.startsWith('color-nord')) name = 'swatch-' + name.slice(6);
		if (/^swatch-nord(7|8|9|1[0-5])$/.test(name)) name = 'raw-' + name;
		if (name.startsWith('color-swatch-')) name = name.slice(6);
		if (d['--' + name] !== undefined) return resolve(d['--' + name], d, depth + 1);
		return ref[2] ? resolve(ref[2], d, depth + 1) : v;
	}
	return v;
}

const roles = [
	'background',
	'foreground',
	'card',
	'card-foreground',
	'popover',
	'popover-foreground',
	'primary',
	'primary-foreground',
	'secondary',
	'secondary-foreground',
	'muted',
	'muted-foreground',
	'accent',
	'accent-foreground',
	'destructive',
	'border',
	'input',
	'ring'
];
const out: Record<string, Record<string, unknown>> = {};
for (const scheme of ['nord', 'catppuccin', 'islands']) {
	out[scheme] = {};
	for (const mode of ['dark', 'light']) {
		const d = cascade(scheme, mode);
		const role: Record<string, string> = {};
		for (const r of roles) {
			const raw =
				scheme !== 'nord' && ['primary', 'accent', 'ring', 'destructive'].includes(r)
					? d['--raw-' + r]
					: d['--' + r];
			role[r] = resolve(raw ?? '', d);
		}
		const task: Record<string, string> = {};
		const on: Record<string, string> = {};
		for (let n = 0; n <= 15; n++) {
			task['nord' + n] = resolve(
				n >= 7 ? `var(--raw-swatch-nord${n})` : `var(--swatch-nord${n})`,
				d
			);
			if (n >= 7) on['nord' + n] = resolve(`var(--swatch-on-nord${n}, var(--swatch-on))`, d);
		}
		out[scheme][mode] = {
			roles: role,
			swatches: task,
			swatchText: on,
			swatchOn10: resolve('var(--swatch-on-10)', d),
			oneTagDark: d['--one-tag-dark'],
			oneTagLight: d['--one-tag-light'],
			hintMix: Number(/muted-foreground\) ([\d.]+)%/.exec(d['--hint'] ?? '')?.[1] ?? 70),
			radius: parseFloat(d['--radius'] ?? '0.625')
		};
	}
}
writeFileSync('kits/kit/values/colors.json', JSON.stringify(out, null, '\t') + '\n');
console.log('wrote kits/kit/values/colors.json');
