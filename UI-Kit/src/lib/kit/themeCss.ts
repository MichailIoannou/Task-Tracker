/**
 * Turns the kit's plain values into CSS that overrides the copied app.css tokens, so every element
 * renders with the kit's (draft) values. The selectors outrank app.css's scheme blocks.
 */
import type { Colors, Fonts } from './types';

const onSurface = ['background', 'card', 'popover', 'muted', 'border', 'input'];
const onText = ['foreground', 'card-foreground', 'popover-foreground', 'muted-foreground'];

/** `scope`: a selector the values apply under (e.g. `.kit-safe`), instead of the whole page. */
export function colorsCss(colors: Colors, scope = ''): string {
	let css = '';
	for (const [scheme, modes] of Object.entries(colors))
		for (const [mode, t] of Object.entries(modes)) {
			const d: string[] = [];
			for (const [k, v] of Object.entries(t.swatches)) {
				const n = Number(k.slice(4));
				d.push(`--${n >= 7 ? 'raw-' : ''}swatch-${k}: ${v}`);
			}
			for (const [k, v] of Object.entries(t.swatchText)) d.push(`--swatch-on-${k}: ${v}`);
			d.push(`--swatch-on-10: ${t.swatchOn10}`);
			d.push(`--one-tag-dark: ${t.oneTagDark}`, `--one-tag-light: ${t.oneTagLight}`);
			d.push(
				`--hint: color-mix(in oklab, var(--muted-foreground) ${t.hintMix}%, var(--background))`,
				`--radius: ${t.radius}rem`
			);
			for (const [r, v] of Object.entries(t.roles)) {
				if (onSurface.includes(r) || onText.includes(r)) {
					const up = onSurface.includes(r) ? 'surface' : 'text';
					d.push(
						`--${r}: color-mix(in oklab, ${v} calc(100% - var(--contrast-up)), var(--${up}-up))`
					);
				} else d.push(`--${r}: ${v}`);
			}
			css += `html:root[data-scheme='${scheme}'][data-theme='${mode}']${scope ? ` ${scope}` : ''} { ${d.join('; ')} }\n`;
		}
	return css;
}

export function fontStyle(f: Fonts, step: string): string {
	const s = f.scale[step];
	if (!s) return '';
	return `font-family: ${f.families[s.family] ?? s.family}; font-size: ${s.size}rem; line-height: ${s.lineHeight}; font-weight: ${s.weight}`;
}

export function fontsCss(f: Fonts): string {
	const d: string[] = [];
	for (const [k, s] of Object.entries(f.scale))
		if (!k.startsWith('editor'))
			d.push(`--text-${k}: ${s.size}rem`, `--text-${k}--line-height: ${s.lineHeight}`);
	d.push(`--font-sans: ${f.families.sans}`, `--font-mono: ${f.families.mono}`);
	for (const [k, w] of Object.entries(f.weights ?? {})) d.push(`--font-weight-${k}: ${w}`);
	const editor = (sel: string, step: string) => `.block-editor ${sel} { ${fontStyle(f, step)} }`;
	return [
		`html:root { ${d.join('; ')}; font-family: ${f.families.sans} }`,
		`.block-editor-wrap .block-editor { ${fontStyle(f, 'editor-body')} }`,
		editor('h1', 'editor-h1'),
		editor('h2', 'editor-h2'),
		editor('h3', 'editor-h3'),
		editor('code', 'editor-code')
	].join('\n');
}
