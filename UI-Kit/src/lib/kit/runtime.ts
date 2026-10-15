/**
 * Run-time kit files of a built showcase (no Vite globs, no DOM, so the unit tests can run it). The globs of
 * `loader.ts` are fixed at build time; a built showcase reads every `kits/<slug>/` (not the default) from disk at start
 * instead (Tauri `read_kits`, or `vite preview`'s `GET /__kit/read`), so saved and imported values need no
 * rebuild. Keys are paths from the project folder: `kits/kit/manifest.json`, `kits/x/components/Card.svelte`.
 */
import { isWritableKit, WORKING_KIT } from './bundle';

export type KitFiles = Record<string, string>;
export type Readers = {
	/** `import.meta.env.DEV`: the dev server's globs are live, nothing is read. */
	dev: boolean;
	/** The Tauri `read_kits` command, when running in Tauri. */
	invoke?: () => Promise<KitFiles>;
	fetch: (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;
};

/** The kit files on disk now, or null (dev server, or no reader answers: a plain static host). */
export async function readKitFiles(r: Readers): Promise<KitFiles | null> {
	if (r.dev) return null;
	try {
		if (r.invoke) return await r.invoke();
		const res = await r.fetch('/__kit/read');
		return res.ok ? ((await res.json()) as KitFiles) : null;
	} catch {
		return null;
	}
}

/** The kit folders (`kits/<slug>`, the working kit always) that have files among these keys (`/kits/x/y.json` or `kits/x/y.json`). */
export function kitDirsOf(keys: string[]): string[] {
	const dirs = new Set([WORKING_KIT]);
	for (const k of keys) {
		const m = /^\/?(kits\/[^/]+)\//.exec(k);
		if (m && isWritableKit(m[1])) dirs.add(m[1]);
	}
	return [...dirs];
}

/**
 * Why a kit's component cannot be used as built: its file on disk (`disk`) was added or changed after the
 * build compiled `built` (undefined: not in the build). Null when the built component is the file on disk.
 */
export function staleProblem(disk: string | undefined, built: string | undefined): string | null {
	if (disk === undefined) return null;
	if (built === undefined) return 'file added after this build (rebuild to load it)';
	const norm = (s: string) => s.replace(/\r\n/g, '\n');
	return norm(disk) === norm(built) ? null : 'file changed after this build (rebuild to load it)';
}
