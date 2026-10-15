/**
 * Kit file operations of the showcase: export a whole kit as one `<name>.kit.json`, import one into
 * `kits/<slug>/`, and copy a fallen-back element from the default kit into the kit. The default kit is only read.
 */
import {
	BUNDLE_FORMAT,
	DEFAULT_KIT,
	RENDER_FAILED,
	checkBundle,
	getPath,
	isObject,
	setPath,
	valueFiles,
	type ImportCheck,
	type Issue,
	type KitBundle,
	type ValueFile
} from './bundle';
import { componentFiles, defaultKit, sourceOf, type LoadedKit } from './loader';
import { writeKitFiles } from './store.svelte';

const json = (v: unknown) => JSON.stringify(v, null, '\t') + '\n';

/** The kit as it is on disk (no defaults filled in): manifest, value files, component sources. */
export async function bundleOf(kit: LoadedKit): Promise<KitBundle> {
	const components: Record<string, string> = {};
	for (const f of componentFiles(kit.dir)) components[f] = (await sourceOf(kit.dir, f)) ?? '';
	const m = kit.raw.manifest;
	return {
		format: BUNDLE_FORMAT,
		version: 1,
		name: isObject(m) && typeof m.kit === 'string' ? m.kit : kit.dir,
		manifest: m,
		values: Object.fromEntries(
			valueFiles.filter((f) => kit.raw.values[f] !== undefined).map((f) => [f, kit.raw.values[f]])
		),
		components
	};
}

/** Downloads the whole kit as one file. */
export async function exportKit(kit: LoadedKit) {
	const b = await bundleOf(kit);
	const url = URL.createObjectURL(new Blob([json(b)], { type: 'application/json' }));
	const a = Object.assign(document.createElement('a'), {
		href: url,
		download: `${b.name.replace(/[^\w.-]+/g, '-')}.kit.json`
	});
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Checks an exported kit file (text); nothing is written. */
export function checkKitFile(text: string): ImportCheck {
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch (e) {
		return { ok: false, error: `not JSON: ${e instanceof Error ? e.message : e}` };
	}
	return checkBundle(data, defaultKit.required, defaultKit.values);
}

/** What a write produced: the page checks after its reload that Vite sees these files. */
export type Written = { dir: string; files: string[] };

/** Writes a checked kit into `kits/<slug>/` (replacing a kit of that name). */
export async function writeBundle(bundle: KitBundle, slug: string): Promise<Written> {
	const dir = `kits/${slug}`;
	const files: Record<string, string> = { ...bundle.components };
	// The manifest's kit name is the bundle's name, so an exported kit keeps the name it was imported under.
	if (isObject(bundle.manifest))
		files['manifest.json'] = json({ ...bundle.manifest, kit: bundle.name });
	for (const [f, v] of Object.entries(bundle.values)) files[`values/${f}.json`] = json(v);
	await writeKitFiles(dir, files, true);
	return { dir, files: Object.keys(files) };
}

/**
 * Copies an element that fell back from the default kit into the kit: its manifest entry, its component file
 * (replacing one that failed to load or to render) and every value that was missing. `issues`: the kit's load
 * issues plus the render failures the showcase saw.
 */
export async function copyFromDefault(
	kit: LoadedKit,
	name: string,
	issues: Issue[] = kit.issues
): Promise<Written> {
	if (kit.dir === DEFAULT_KIT) throw new Error('the default kit is read-only');
	const el = kit.required.find((e) => e.name === name);
	if (!el) throw new Error(`unknown element ${name}`);

	const files: Record<string, string> = {};
	const m = isObject(kit.raw.manifest)
		? structuredClone(kit.raw.manifest)
		: { kit: kit.dir, version: 1 };
	const elements = Array.isArray(m.elements) ? m.elements : [];
	if (!elements.some((e) => isObject(e) && e.name === name)) {
		m.elements = [...elements, el];
		files['manifest.json'] = json(m);
	}
	// A kit's own file that loads is kept (it was only missing from the manifest); a missing or broken one is replaced.
	const broken = issues.some(
		(i) =>
			i.name === name &&
			(i.problem.startsWith('failed to load') || i.problem.startsWith(RENDER_FAILED))
	);
	if (
		el.kind === 'component' &&
		el.file &&
		// A render failure loaded fine (source 'kit') but is broken all the same.
		(broken || (kit.source[name] === 'default' && !componentFiles(kit.dir).includes(el.file)))
	) {
		const src = await sourceOf(DEFAULT_KIT, el.file);
		if (src === undefined) throw new Error(`default kit has no ${el.file}`);
		files[el.file] = src;
	}
	const byFile = new Map<ValueFile, string[][]>();
	for (const i of issues)
		// A value the kit has for a name only missing from its manifest is kept, like its own component file.
		if (
			i.name === name &&
			i.path &&
			!(
				i.problem.startsWith('not in the kit manifest') &&
				getPath(kit.raw.values[i.path[0] as ValueFile], i.path.slice(1)) !== undefined
			)
		) {
			const f = i.path[0] as ValueFile;
			byFile.set(f, [...(byFile.get(f) ?? []), i.path.slice(1)]);
		}
	for (const [f, paths] of byFile) {
		const raw = kit.raw.values[f];
		const next = isObject(raw) ? structuredClone(raw) : {};
		for (const p of paths) {
			const v = structuredClone(getPath(defaultKit.values[f], p));
			if (p.length) setPath(next, p, v);
			else Object.assign(next, v);
		}
		files[`values/${f}.json`] = json(next);
	}
	await writeKitFiles(kit.dir, files);
	return { dir: kit.dir, files: Object.keys(files) };
}
