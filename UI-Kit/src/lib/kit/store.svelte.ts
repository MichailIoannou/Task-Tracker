/**
 * Saved vs draft kit values. Edits go to `draft` only; nothing is written until a row's Save or a tab's
 * Save all. The draft is kept in sessionStorage so a hot reload after a save keeps other unsaved edits.
 */
import { isDeletableKit, isWritableKit, WORKING_KIT } from './bundle';
import type { KitValues, ValuePath } from './types';

const KEY = 'kit-draft';

function get(obj: unknown, path: ValuePath): unknown {
	return path.reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], obj);
}
function set(obj: unknown, path: ValuePath, v: unknown) {
	const parent = get(obj, path.slice(0, -1)) as Record<string, unknown>;
	parent[path[path.length - 1]] = clone(v);
}
/** JSON deep copy: works on $state proxies (structuredClone does not); the values are plain JSON. */
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Fills keys of `saved` missing from a stored draft (the files may have gained keys since). */
function merge(stored: unknown, saved: unknown): unknown {
	if (typeof saved !== 'object' || saved === null) return stored ?? saved;
	if (typeof stored !== 'object' || stored === null) return clone(saved);
	const out: Record<string, unknown> = { ...(stored as Record<string, unknown>) };
	for (const [k, v] of Object.entries(saved)) out[k] = merge(out[k], v);
	return out;
}

/**
 * Writes files (`path` -> content) into a kit folder (`kits/<slug>`) in one request, so a reload caused
 * by the first file cannot cut an import short. `replace` empties the folder first. The default kit is refused
 * here and by the writer.
 */
export async function writeKitFiles(kit: string, files: Record<string, string>, replace = false) {
	if (!isWritableKit(kit)) throw new Error(`${kit} is read-only`);
	if ('__TAURI_INTERNALS__' in window) {
		const { invoke } = await import('@tauri-apps/api/core');
		await invoke('save_kit_files', { kit, files, replace });
		return;
	}
	const r = await fetch('/__kit/save', {
		method: 'POST',
		body: JSON.stringify({ kit, files, replace })
	});
	if (!r.ok) throw new Error(await r.text());
}

/** Deletes an imported kit folder (`kits/<slug>`); the working kit and the default kit cannot be deleted. */
export async function deleteKit(kit: string) {
	if (!isDeletableKit(kit)) throw new Error(`${kit} cannot be deleted`);
	if ('__TAURI_INTERNALS__' in window) {
		const { invoke } = await import('@tauri-apps/api/core');
		await invoke('delete_kit', { kit });
		return;
	}
	const r = await fetch('/__kit/delete', { method: 'POST', body: JSON.stringify({ kit }) });
	if (!r.ok) throw new Error(await r.text());
}

export class KitStore {
	saved = $state() as KitValues;
	draft = $state() as KitValues;
	error = $state('');

	/** The kit folder the values are saved to. */
	readonly kit: string;

	constructor(values: KitValues, kit = WORKING_KIT) {
		this.kit = kit;
		this.saved = clone(values);
		let stored: unknown;
		try {
			stored = JSON.parse(sessionStorage.getItem(this.key) ?? 'null');
		} catch {
			stored = null;
		}
		this.draft = merge(stored, values) as KitValues;
	}

	private get key() {
		return this.kit === WORKING_KIT ? KEY : `${KEY}:${this.kit}`;
	}
	persist() {
		sessionStorage.setItem(this.key, JSON.stringify(this.draft));
	}

	dirty(paths: ValuePath[]) {
		return paths.some((p) => !same(get(this.draft, p), get(this.saved, p)));
	}
	fileDirty(file: keyof KitValues) {
		return !same(this.draft[file], this.saved[file]);
	}
	reset(paths: ValuePath[]) {
		for (const p of paths) set(this.draft, p, get(this.saved, p));
		this.persist();
	}

	private async write(file: keyof KitValues, next: KitValues[keyof KitValues]) {
		this.error = '';
		try {
			await writeKitFiles(this.kit, {
				[`values/${file}.json`]: JSON.stringify(next, null, '\t') + '\n'
			});
			(this.saved as Record<string, unknown>)[file] = clone(next);
		} catch (e) {
			this.error = `Saving ${file}.json failed: ${e instanceof Error ? e.message : e}`;
		}
	}
	/** Saves only these paths: the file is written as saved + this row's draft. */
	async saveRow(paths: ValuePath[]) {
		const file = paths[0][0] as keyof KitValues;
		const next = clone($state.snapshot(this.saved)) as KitValues;
		for (const p of paths) set(next, p, $state.snapshot(get(this.draft, p)));
		await this.write(file, next[file]);
	}
	/** Save all for a tab: writes the whole draft of that value file. */
	async saveFile(file: keyof KitValues) {
		await this.write(file, clone($state.snapshot(this.draft[file])));
	}
}
