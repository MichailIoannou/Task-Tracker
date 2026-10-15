/**
 * Pure kit logic (no Vite globs, no DOM), shared by the loader, the import/export UI, the save endpoint and the
 * unit tests: checking a kit against the required element names, per-element value fallback, kit folders, and the
 * one-file export format (`<name>.kit.json`).
 */
import type { KitValues } from './types';

export type ElementDef = {
	name: string;
	category: string;
	kind: 'value' | 'component';
	description: string;
	file?: string;
	/** Per project: which of its files use the element (`{ "Task Tracker": ["lib/x.svelte"] }`). */
	usedIn: UsedIn;
};
export type UsedIn = Record<string, string[]>;
export type Manifest = { kit: string; version: number; elements: ElementDef[] };
/** `path`: the value path the default was used for (values only), so it can be copied into the kit. */
export type Issue = { name: string; problem: string; path?: string[] };

export const valueFiles = ['fonts', 'colors', 'components'] as const;
export type ValueFile = (typeof valueFiles)[number];

/** One whole kit as one file: manifest, value files and component sources (keyed `components/X.svelte`). */
export type KitBundle = {
	format: typeof BUNDLE_FORMAT;
	version: 1;
	name: string;
	manifest: unknown;
	values: Partial<Record<ValueFile, unknown>>;
	components: Record<string, string>;
};
export const BUNDLE_FORMAT = 'ui-kit';
/** Format id of files exported before the rename; still accepted on import. */
export const OLD_BUNDLE_FORMAT = 'task-tracker-ui-kit';

/** Every kit is a folder `kits/<slug>`; these two are fixed: the shipped default and the working kit. */
export const DEFAULT_KIT = 'kits/default';
export const WORKING_KIT = 'kits/kit';
/** Kit folders the showcase may write: `kits/<slug>`. Never `kits/default`. */
export const isWritableKit = (dir: string) =>
	dir !== DEFAULT_KIT && /^kits\/[a-z0-9][a-z0-9-]*$/.test(dir);
/** Only imported kits can be deleted (not the working kit). */
export const isDeletableKit = (dir: string) => dir !== WORKING_KIT && isWritableKit(dir);
/** Number of files of an element's uses over all projects (also reads the old `string[]` form). */
export const usedFiles = (u: UsedIn | string[] | undefined): string[] =>
	Array.isArray(u) ? u : Object.values(u ?? {}).flat();
export const isComponentPath = (p: string) => /^components\/[A-Za-z0-9_-]+\.svelte$/.test(p);

/** Folder name for an imported kit (`My Kit!` -> `my-kit`). */
export function slugOf(name: string): string {
	const s = name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return !s || s === 'default' || s === 'kit' ? `${s || 'imported'}-imported` : s;
}

export const isObject = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

/** Single values of a scheme + mode in colors.json (outside roles and swatches) and their element names. */
export const themeValueNames: Record<string, string> = {
	swatchOn10: 'color.swatch-on-10',
	oneTagDark: 'color.one-tag-dark',
	oneTagLight: 'color.one-tag-light',
	hintMix: 'color.hint',
	radius: 'theme.radius'
};

/** The element name a value path belongs to (`colors.nord.dark.roles.card` -> `color.card`), else the path. */
export function elementOf(path: string[]): string {
	const p = path;
	if (p[0] === 'fonts' && p[1] === 'scale' && p[2]) return `font.${p[2]}`;
	if (p[0] === 'fonts' && p[1] === 'families' && p[2]) return `font.family.${p[2]}`;
	if (p[0] === 'fonts' && p[1] === 'weights' && p[2]) return `font.weight.${p[2]}`;
	if (p[0] === 'colors' && p[3] === 'roles' && p[4]) return `color.${p[4]}`;
	if (p[0] === 'colors' && (p[3] === 'swatches' || p[3] === 'swatchText') && p[4])
		return `color.swatch.${p[4]}`;
	if (p[0] === 'colors' && p[3] && p[3] in themeValueNames) return themeValueNames[p[3]];
	if (p[0] === 'components' && p[1]) return p[1];
	return path.join('.');
}

/**
 * Every key of `def` missing (or of another type) in `active` is taken from `def` and reported. Elements in
 * `skip` (names missing from the kit manifest) take the default even when the kit has a value, so the
 * manifest check and the values agree.
 */
export function fill(
	active: unknown,
	def: unknown,
	path: string[],
	issues: Issue[],
	skip: Set<string> = new Set()
): unknown {
	const name = elementOf(path);
	const at = name === path.join('.') ? '' : ` (${path.join('.')})`;
	if (at && skip.has(name)) {
		issues.push({ name, problem: `not in the kit manifest${at}, using default`, path });
		return structuredClone(def);
	}
	if (!isObject(def)) {
		if (active === undefined || typeof active !== typeof def) {
			issues.push({ name, problem: `value missing in kit${at}, using default`, path });
			return def;
		}
		return active;
	}
	if (!isObject(active)) {
		// Above element level (a whole file or scheme missing): descend, so each element is reported.
		if (!at) {
			const out: Record<string, unknown> = {};
			for (const k of Object.keys(def))
				out[k] = fill(undefined, def[k], [...path, k], issues, skip);
			return out;
		}
		issues.push({ name, problem: `value group missing in kit${at}, using default`, path });
		return structuredClone(def);
	}
	const out: Record<string, unknown> = { ...active };
	for (const k of Object.keys(def)) out[k] = fill(active[k], def[k], [...path, k], issues, skip);
	return out;
}

/** The kit's value files with every missing value taken from the default kit (each one reported). */
export function fillValues(
	raw: Partial<Record<ValueFile, unknown>>,
	defaults: KitValues,
	issues: Issue[],
	skip: Set<string> = new Set()
): KitValues {
	return Object.fromEntries(
		valueFiles.map((f) => [f, fill(raw[f], defaults[f], [f], issues, skip)])
	) as KitValues;
}

/** The element names of a kit manifest, or null when it is not a manifest. */
export function namesOf(manifest: unknown): Set<string> | null {
	if (!isObject(manifest) || !Array.isArray(manifest.elements)) return null;
	return new Set(
		manifest.elements.filter(isObject).flatMap((e) => (typeof e.name === 'string' ? [e.name] : []))
	);
}

/** The required element names a kit manifest lacks (all of them when it is not a manifest). */
export function missingNames(manifest: unknown, required: ElementDef[]): Set<string> {
	const names = namesOf(manifest) ?? new Set<string>();
	return new Set(required.filter((e) => !names.has(e.name)).map((e) => e.name));
}

/** Start of the issue of a kit component that throws while rendering (the showcase then shows the default). */
export const RENDER_FAILED = 'failed to render';
export const renderIssue = (name: string, error: unknown): Issue => ({
	name,
	problem: `${RENDER_FAILED}: ${error instanceof Error ? error.message : String(error)}, using default`
});

export const UNKNOWN_NAME = 'unknown element name, ignored';
/** Whether an issue is a fallback to the default (an unknown name in the kit is only ignored). */
export const isFallback = (i: Issue) => i.problem !== UNKNOWN_NAME;

/** Checks a kit manifest against the required names: missing names, and names the showcase does not know. */
export function manifestIssues(manifest: unknown, required: ElementDef[]): Issue[] {
	const names = namesOf(manifest) ?? new Set<string>();
	const known = new Set(required.map((e) => e.name));
	return [
		...(namesOf(manifest)
			? []
			: [{ name: 'manifest', problem: 'manifest.json missing or invalid' }]),
		...required
			.filter((e) => !names.has(e.name))
			.map((e) => ({ name: e.name, problem: 'not in the kit manifest, using default' })),
		...[...names].filter((n) => !known.has(n)).map((n) => ({ name: n, problem: UNKNOWN_NAME }))
	];
}

/** Loads a component; a missing file or a failing import counts as missing (the error is returned). */
export async function loadComponent<C>(
	load: (() => Promise<{ default: C }>) | undefined
): Promise<C | string> {
	if (!load) return 'file missing';
	try {
		return (await load()).default;
	} catch (e) {
		return `failed to load: ${e instanceof Error ? e.message : String(e)}`;
	}
}

export type ImportCheck =
	{ ok: false; error: string } | { ok: true; bundle: KitBundle; slug: string; missing: Issue[] };

/**
 * Checks an exported kit file before import: the format is fatal; everything missing (names, component files,
 * values) is listed, since the showcase falls back to the default kit per element.
 */
export function checkBundle(
	data: unknown,
	required: ElementDef[],
	defaults: KitValues
): ImportCheck {
	if (!isObject(data) || (data.format !== BUNDLE_FORMAT && data.format !== OLD_BUNDLE_FORMAT))
		return { ok: false, error: `not a kit file (format must be "${BUNDLE_FORMAT}")` };
	if (typeof data.name !== 'string' || !data.name.trim())
		return { ok: false, error: 'kit file has no name' };
	const components = isObject(data.components) ? data.components : {};
	const bad = Object.entries(components).filter(
		([p, src]) => !isComponentPath(p) || typeof src !== 'string'
	);
	if (bad.length)
		return { ok: false, error: `bad component entries: ${bad.map(([p]) => p).join(', ')}` };
	const values = isObject(data.values) ? data.values : {};
	const bundle: KitBundle = {
		format: BUNDLE_FORMAT,
		version: 1,
		name: data.name.trim(),
		manifest: data.manifest,
		values: Object.fromEntries(valueFiles.filter((f) => f in values).map((f) => [f, values[f]])),
		components: components as Record<string, string>
	};
	const missing = manifestIssues(bundle.manifest, required);
	for (const el of required)
		if (el.kind === 'component' && el.file && !(el.file in bundle.components))
			missing.push({ name: el.name, problem: 'component file missing, using default' });
	fillValues(bundle.values, defaults, missing, missingNames(bundle.manifest, required));
	return { ok: true, bundle, slug: slugOf(bundle.name), missing };
}

/** One line per element: `name: problem; problem`, so a summary does not list a colour six times. */
export function summarize(issues: Issue[]): string[] {
	const by = new Map<string, Set<string>>();
	for (const i of issues) {
		const p = i.path ? i.problem.replace(/ \([\w.-]+\)/, '') : i.problem;
		by.set(i.name, (by.get(i.name) ?? new Set()).add(p));
	}
	return [...by].map(([n, ps]) => `${n}: ${[...ps].join('; ')}`);
}

/** Sets `path` in `obj`, creating objects on the way. */
export function setPath(obj: Record<string, unknown>, path: string[], v: unknown) {
	let o = obj;
	for (const k of path.slice(0, -1)) {
		if (!isObject(o[k])) o[k] = {};
		o = o[k] as Record<string, unknown>;
	}
	o[path[path.length - 1]] = v;
}
export function getPath(obj: unknown, path: string[]): unknown {
	return path.reduce<unknown>((o, k) => (isObject(o) ? o[k] : undefined), obj);
}
