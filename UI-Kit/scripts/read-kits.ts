/**
 * Node side of the run-time kit reader (`vite preview` / dev server `GET /__kit/read`, same as the Tauri
 * `read_kits`): every file of each `kits/<slug>/` with a valid slug except the default, keyed by its path from `root`.
 */
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isWritableKit } from '../src/lib/kit/bundle';

export async function readKits(root: string): Promise<Record<string, string>> {
	const out: Record<string, string> = {};
	const slugs = await readdir(resolve(root, 'kits'), { withFileTypes: true }).catch(() => []);
	const dirs = slugs
		.filter((d) => d.isDirectory() && isWritableKit(`kits/${d.name}`))
		.map((d) => `kits/${d.name}`);
	for (const dir of dirs)
		for (const [sub, ext] of [
			['', '.json'],
			['values/', '.json'],
			['components/', '.svelte']
		]) {
			const names = await readdir(resolve(root, dir, sub), { withFileTypes: true }).catch(() => []);
			for (const n of names)
				if (n.isFile() && n.name.endsWith(ext))
					out[`${dir}/${sub}${n.name}`] = await readFile(resolve(root, dir, sub, n.name), 'utf8');
		}
	return out;
}
