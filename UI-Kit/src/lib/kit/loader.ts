/**
 * Resolves every element name of the required list (kits/default/manifest.json) from the chosen kit folder
 * (`kits/kit/`, an imported `kits/<slug>/`, or `kits/default/` itself), falling back to kits/default/ per element.
 * Every fallback is recorded as an issue (never silent); a component whose import fails counts as missing.
 */
import type { Component } from 'svelte';
import {
	DEFAULT_KIT,
	fillValues,
	loadComponent,
	manifestIssues,
	missingNames,
	namesOf,
	valueFiles,
	type ElementDef,
	type Issue,
	type Manifest,
	type ValueFile,
	WORKING_KIT
} from './bundle';
import type { KitValues } from './types';
import { kitDirsOf, readKitFiles, staleProblem, type KitFiles } from './runtime';

export type { ElementDef, Issue, Manifest } from './bundle';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyComponent = Component<any>;
export type LoadedKit = {
	/** The kit folder: `kits/<slug>` (`kits/kit`, `kits/default`, imported kits). */
	dir: string;
	required: ElementDef[];
	components: Record<string, AnyComponent>;
	/** Where each component came from. */
	source: Record<string, 'kit' | 'default'>;
	/** Default-kit components, for render-error fallbacks and the safety switch. */
	defaults: Record<string, AnyComponent>;
	values: KitValues;
	/** The kit's own files as they are (no defaults filled in), for export and copy-from-default. */
	raw: { manifest: unknown; values: Partial<Record<ValueFile, unknown>> };
	issues: Issue[];
};

type Mod = { default: AnyComponent };
const componentGlob = import.meta.glob<Mod>(['/kits/*/components/*.svelte']);
const sourceGlob = import.meta.glob<string>(['/kits/*/components/*.svelte'], {
	query: '?raw',
	import: 'default'
});
const jsonGlob = import.meta.glob<unknown>(['/kits/*/*.json', '/kits/*/values/*.json'], {
	import: 'default'
});
const defaultJson = import.meta.glob<unknown>(
	['/kits/default/*.json', '/kits/default/values/*.json'],
	{
		eager: true,
		import: 'default'
	}
);

const required = (defaultJson[`/${DEFAULT_KIT}/manifest.json`] as Manifest).elements;
const defaultValues = Object.fromEntries(
	valueFiles.map((f) => [f, defaultJson[`/${DEFAULT_KIT}/values/${f}.json`]])
) as KitValues;
export const defaultKit = { required, values: defaultValues };

/** The kit files on disk at start in a built showcase (see `runtime.ts`); null under the dev server. */
let runtime: KitFiles | null = null;

/** Reads the kit files at run time in a built showcase; call before `kitDirs` / `loadKit`. */
export async function initKitFiles() {
	runtime = await readKitFiles({
		dev: import.meta.env.DEV,
		invoke:
			'__TAURI_INTERNALS__' in window
				? async () => (await import('@tauri-apps/api/core')).invoke<KitFiles>('read_kits')
				: undefined,
		fetch: (url) => fetch(url)
	});
}

/** The keys (`/kits/kit/manifest.json`, ...) of every kit file the showcase knows (default kit excluded). */
const knownFiles = () =>
	runtime
		? Object.keys(runtime).map((k) => `/${k}`)
		: [...Object.keys(jsonGlob), ...Object.keys(componentGlob)];

/** Every kit folder in the project: `kits/kit`, `kits/<slug>`..., `kits/default` last. */
export function kitDirs(): string[] {
	return [...kitDirsOf(knownFiles()), DEFAULT_KIT];
}

async function json(dir: string, path: string): Promise<unknown> {
	if (dir === DEFAULT_KIT) return structuredClone(defaultJson[`/${dir}/${path}`]);
	if (runtime) {
		const text = runtime[`${dir}/${path}`];
		return text === undefined ? undefined : JSON.parse(text);
	}
	const load = jsonGlob[`/${dir}/${path}`];
	return load ? await load() : undefined;
}

/** The raw source of a component file (`components/X.svelte`) of a kit, if it has one. */
export async function sourceOf(dir: string, file: string): Promise<string | undefined> {
	if (runtime && dir !== DEFAULT_KIT) return runtime[`${dir}/${file}`];
	const load = sourceGlob[`/${dir}/${file}`];
	return load ? await load() : undefined;
}
/** Every file (`manifest.json`, `values/x.json`, `components/X.svelte`) Vite currently sees in a kit folder. */
export const filesOf = (dir: string) =>
	knownFiles()
		.filter((k) => k.startsWith(`/${dir}/`))
		.map((k) => k.slice(dir.length + 2));
/** The component files (`components/X.svelte`) a kit folder has. */
export const componentFiles = (dir: string) =>
	(runtime && dir !== DEFAULT_KIT ? knownFiles() : Object.keys(sourceGlob))
		.filter((k) => k.startsWith(`/${dir}/components/`))
		.map((k) => k.slice(dir.length + 2));

export async function loadKit(dir = WORKING_KIT): Promise<LoadedKit> {
	const manifest = await json(dir, 'manifest.json').catch(() => undefined);
	const issues = manifestIssues(manifest, required);
	const provided = namesOf(manifest) ?? new Set<string>();

	const components: Record<string, AnyComponent> = {};
	const defaults: Record<string, AnyComponent> = {};
	const source: Record<string, 'kit' | 'default'> = {};
	for (const el of required) {
		if (el.kind !== 'component' || !el.file) continue;
		const def = await loadComponent(componentGlob[`/${DEFAULT_KIT}/${el.file}`]);
		if (typeof def === 'string') {
			issues.push({ name: el.name, problem: `default component ${def}` });
			continue;
		}
		defaults[el.name] = def;
		// An element missing from the kit manifest is not the kit's: the default is used (already reported).
		let own = provided.has(el.name)
			? await loadComponent(componentGlob[`/${dir}/${el.file}`])
			: null;
		// A built showcase compiled its components at build time: a file added or changed since needs a rebuild
		// (the built one would be stale), so it counts as missing.
		if (runtime && own !== null && provided.has(el.name)) {
			const built = sourceGlob[`/${dir}/${el.file}`];
			const stale = staleProblem(runtime[`${dir}/${el.file}`], built ? await built() : undefined);
			if (stale) own = stale;
		}
		if (own === null || typeof own === 'string') {
			if (own) issues.push({ name: el.name, problem: `${own}, using default` });
			components[el.name] = def;
			source[el.name] = 'default';
		} else {
			components[el.name] = own;
			source[el.name] = 'kit';
		}
	}

	const rawValues: Partial<Record<ValueFile, unknown>> = {};
	for (const f of valueFiles) {
		try {
			rawValues[f] = await json(dir, `values/${f}.json`);
		} catch (e) {
			issues.push({ name: f, problem: `values/${f}.json failed to load: ${e}` });
		}
	}
	const values = fillValues(rawValues, defaultValues, issues, missingNames(manifest, required));
	return {
		dir,
		required,
		components,
		source,
		defaults,
		values,
		raw: { manifest, values: rawValues },
		issues
	};
}
